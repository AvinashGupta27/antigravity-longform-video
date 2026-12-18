import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const CONTENT_TYPES = new Map([
  [".css", "text/css; charset=utf-8"],
  [".woff2", "font/woff2"],
  [".wav", "audio/wav"],
  [".mp3", "audio/mpeg"],
  [".m4a", "audio/mp4"],
  [".aac", "audio/aac"],
  [".flac", "audio/flac"],
  [".ogg", "audio/ogg"],
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".webp", "image/webp"],
  [".gif", "image/gif"],
  [".svg", "image/svg+xml"],
  [".mp4", "video/mp4"],
  [".mov", "video/quicktime"],
  [".webm", "video/webm"],
  [".mkv", "video/x-matroska"],
]);

const LOOPBACK_ORIGIN_RE = /^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/;

function guessContentType(filePath) {
  return CONTENT_TYPES.get(path.extname(filePath).toLowerCase()) ?? "application/octet-stream";
}

function parseRangeHeader(rangeHeader, totalSize) {
  if (typeof rangeHeader !== "string" || !rangeHeader.startsWith("bytes=")) {
    return null;
  }
  const spec = rangeHeader.slice("bytes=".length).split(",")[0].trim();
  const dashIdx = spec.indexOf("-");
  if (dashIdx === -1) {
    return null;
  }

  const startStr = spec.slice(0, dashIdx);
  const endStr = spec.slice(dashIdx + 1);
  let start;
  let end;

  if (startStr === "") {
    const suffixLen = Number(endStr);
    if (!Number.isSafeInteger(suffixLen) || suffixLen <= 0) {
      return null;
    }
    start = Math.max(0, totalSize - suffixLen);
    end = totalSize - 1;
  } else {
    start = Number(startStr);
    end = endStr === "" ? totalSize - 1 : Number(endStr);
  }

  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start < 0 ||
    end >= totalSize ||
    start > end
  ) {
    return "invalid";
  }

  return { start, end };
}

function openRegularFileNoFollow(filePath) {
  let lstat;
  try {
    lstat = fs.lstatSync(filePath);
  } catch {
    return { status: 404 };
  }
  if (lstat.isSymbolicLink() || !lstat.isFile()) {
    return { status: 403 };
  }

  const noFollowFlag = fs.constants.O_NOFOLLOW ?? 0;
  let fd;
  try {
    fd = fs.openSync(filePath, fs.constants.O_RDONLY | noFollowFlag);
    const fstat = fs.fstatSync(fd);
    if (
      !fstat.isFile() ||
      (lstat.ino && fstat.ino && lstat.ino !== fstat.ino) ||
      (lstat.dev && fstat.dev && lstat.dev !== fstat.dev)
    ) {
      fs.closeSync(fd);
      return { status: 403 };
    }
    return { status: 200, fd, size: fstat.size };
  } catch {
    if (typeof fd === "number") {
      try {
        fs.closeSync(fd);
      } catch {
        // Ignore close failure
      }
    }
    return { status: 403 };
  }
}

/**
 * Starts a read-only allowlisted HTTP asset server bound strictly to 127.0.0.1
 * with Host header verification, loopback-only CORS, no-follow file opening,
 * and an unguessable per-run token prefix.
 */
export async function startAllowlistedAssetServer() {
  const token = crypto.randomUUID();
  const allowlist = new Map();
  let boundPort = 0;

  const server = http.createServer((req, res) => {
    const expectedHost = `127.0.0.1:${boundPort}`;
    const hostHeader = typeof req.headers.host === "string" ? req.headers.host.toLowerCase() : "";
    if (hostHeader !== expectedHost) {
      res.writeHead(403, { "Content-Type": "text/plain" });
      res.end("Forbidden Host");
      return;
    }

    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { "Content-Type": "text/plain" });
      res.end("Method Not Allowed");
      return;
    }

    let pathname;
    try {
      const url = new URL(req.url ?? "/", `http://${expectedHost}`);
      pathname = decodeURIComponent(url.pathname);
    } catch {
      res.writeHead(400);
      res.end();
      return;
    }

    const expectedPrefix = `/${token}/`;
    if (!pathname.startsWith(expectedPrefix)) {
      res.writeHead(403);
      res.end();
      return;
    }

    const routeKey = pathname.slice(expectedPrefix.length);
    const entry = allowlist.get(routeKey);
    if (!entry) {
      res.writeHead(404);
      res.end();
      return;
    }

    const opened = openRegularFileNoFollow(entry.filePath);
    if (opened.status !== 200) {
      res.writeHead(opened.status);
      res.end();
      return;
    }

    const baseHeaders = {
      "Content-Type": entry.contentType,
      "Accept-Ranges": "bytes",
      "Cache-Control": "no-store",
      Vary: "Origin",
    };

    const requestOrigin = req.headers.origin;
    if (typeof requestOrigin === "string" && LOOPBACK_ORIGIN_RE.test(requestOrigin)) {
      baseHeaders["Access-Control-Allow-Origin"] = requestOrigin;
    }

    const range = parseRangeHeader(req.headers.range, opened.size);
    if (range === "invalid") {
      fs.closeSync(opened.fd);
      res.writeHead(416, {
        ...baseHeaders,
        "Content-Range": `bytes */${opened.size}`,
      });
      res.end();
      return;
    }

    if (range) {
      const chunkSize = range.end - range.start + 1;
      res.writeHead(206, {
        ...baseHeaders,
        "Content-Range": `bytes ${range.start}-${range.end}/${opened.size}`,
        "Content-Length": String(chunkSize),
      });
      if (req.method === "HEAD") {
        fs.closeSync(opened.fd);
        res.end();
        return;
      }
      const stream = fs.createReadStream("", {
        fd: opened.fd,
        start: range.start,
        end: range.end,
        autoClose: true,
      });
      stream.on("error", () => res.destroy());
      stream.pipe(res);
      return;
    }

    res.writeHead(200, {
      ...baseHeaders,
      "Content-Length": String(opened.size),
    });
    if (req.method === "HEAD") {
      fs.closeSync(opened.fd);
      res.end();
      return;
    }
    const stream = fs.createReadStream("", {
      fd: opened.fd,
      start: 0,
      autoClose: true,
    });
    stream.on("error", () => res.destroy());
    stream.pipe(res);
  });

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });

  const address = server.address();
  boundPort = typeof address === "object" && address ? address.port : 0;
  const baseUrl = `http://127.0.0.1:${boundPort}/${token}`;

  return {
    baseUrl,
    registerFile(routeKey, filePath, contentType = guessContentType(filePath)) {
      const cleanKey = String(routeKey).replaceAll("\\", "/").replace(/^\/+/, "");
      allowlist.set(cleanKey, {
        filePath,
        contentType,
      });
      return `${baseUrl}/${cleanKey
        .split("/")
        .map((segment) => encodeURIComponent(segment))
        .join("/")}`;
    },
    async close() {
      server.closeIdleConnections?.();
      server.closeAllConnections?.();
      await new Promise((resolve) => {
        server.close(() => resolve());
      });
    },
  };
}
