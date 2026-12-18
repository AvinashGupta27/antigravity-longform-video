# WhisperX Alignment Setup (Planned — Phase 5)

> **Status:** Planned integration. Do **not** install WhisperX yet during Phase 1 unless you are preparing an independent environment.

---

## 1. Non-Destructive Alignment Principles

- Original voiceover files (`MP3` / `WAV`) are **read-only inputs**.
- Before alignment runs, the source audio is hashed with SHA-256 and locked in `<USER_PROJECT_DIR>/.protected-manifest.json` (`cli/lib/protectedManifest.mjs`).
- WhisperX runs in an **isolated Python virtual environment** (`tools/whisperx/.venv/`, excluded from Git) and outputs:
  - `<stem>.alignment.json` (word anchors, phrases, sentences, speech intervals, diagnostics)
  - `<stem>.whisperx.json`
  - `<stem>.transcript.txt`
  - `<stem>.srt`
  - `<stem>.timing-report.md` (flags unaligned tokens, low confidence `< 0.50`, duration anomalies, and long pauses)

---

## 2. Separate Installation & License Notes

- **WhisperX & PyTorch:** Installed separately by the user from pinned `requirements-lock.txt` in a later phase (`CPU int8` or `CUDA` GPU).
- **FFmpeg:** Installed separately by the user and passed via `PATH` or explicit flag.
- **Model Weights:** Upstream Faster-Whisper, wav2vec2, and pyannote models carry their own licenses and download terms; verify them before commercial use.
