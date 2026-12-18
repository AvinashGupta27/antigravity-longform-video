# AGENTS.md — Master Instructions for Antigravity Agents

These instructions apply unconditionally to every AI assistant operating inside `antigravity-longform-video`.

---

## 1. Project Identity & Phase Boundary

- **Project:** `antigravity-longform-video` (*Long-Form Video Production with Antigravity*)
- **Independence:** This is an independent Apache-2.0 framework, not an official Google or Remotion product.
- **Current Stage:** Respect `docs/ROADMAP.md`. Never claim planned modules or unimplemented CLI commands are operational.

---

## 2. Non-Negotiable Safety & Non-Destructive Rules

1. **Read-Only Workspace Audit First:** Before installing dependencies, downloading tools, or creating files, inspect the host environment and any existing user workspace read-only.
2. **Strict External Workspace Isolation:** Never store user voiceovers, episodes, brand assets, renders, or `.env` credentials inside `antigravity-longform-video/`. All user production files belong in an external `--project-dir`.
3. **Protect Original Media & Voiceovers:** Never trim, stretch, re-encode, normalize, overwrite, or delete original voiceover files. Lock originals with SHA-256 hashes (`cli/lib/protectedManifest.mjs`).
4. **Safe Path & Overwrite Discipline:** Route all file writes through `cli/lib/pathSandbox.mjs` and `cli/lib/overwriteGuard.mjs` (`reject` or `backup` policy; never silent overwrite).
5. **No Untrusted Script Execution:** Never execute downloaded third-party scripts or untrusted repository hooks automatically.
6. **Credential Protection:** Never read, print, log, or commit API keys, tokens, cookies, or `.env` contents.

---

## 3. Licensing & Asset Provenance Rules

1. **Public != Reusable:** Never assume an image, video, meme, font, or sound effect is reusable because it is publicly accessible online.
2. **Pre-Download Duplicate Check:** Always check the external workspace's canonical asset registry before downloading anything.
3. **Verified Rights Required:** Every asset must record source URL, canonical ID, creator, license name/URL, verification status, and SHA-256. Memes default to `UNVERIFIED` and require explicit human approval.
4. **Separate Licenses:** Inform users that Remotion, FFmpeg, and WhisperX/model weights are separately installed and carry their own licenses.

---

## 4. Antigravity Rules & Skills

Follow the workspace rules in `.agents/rules/` and activate the matching procedure in `.agents/skills/*/SKILL.md` whenever performing workspace audits, asset acquisition, voiceover alignment, or quality control.
