---
name: voiceover-alignment
description: >-
  Lock original voiceover files with SHA-256 integrity hashes and run read-only
  word-level transcription or forced alignment without modifying source audio.
---

# Voiceover Alignment Skill

Use this skill when ingesting a voiceover or generating word-level timestamps for visual and SFX synchronization.

## Steps

1. **Confirm External Workspace & Immutability:**
   - Verify the voiceover resides inside `<USER_PROJECT_DIR>/voiceover/raw/` (never inside the template repository).
   - Lock the original audio file in `<USER_PROJECT_DIR>/.protected-manifest.json` using `protectOriginalFile()` (`cli/lib/protectedManifest.mjs`).
   - Verify pre-operation integrity with `verifyProtectedFile()`.
2. **Never Alter Source Audio:**
   - Do not trim, normalize, time-stretch, compress, or overwrite the source MP3/WAV.
   - Any tail fades or gain adjustments must happen non-destructively at render/mix time.
3. **Check Alignment Tooling Availability (Read-Only):**
   - Check whether the optional isolated WhisperX environment (`tools/whisperx/.venv/`) and `ffmpeg` are installed before running alignment; ask the user before installing missing tools.
4. **Run Read-Only Alignment & Inspect Diagnostics (Once Phase 5 Is Active):**
   - Output `.alignment.json`, `.whisperx.json`, `.srt`, `.transcript.txt`, and `.timing-report.md` into `<USER_PROJECT_DIR>/voiceover/alignments/`.
   - Inspect `.timing-report.md` for unaligned tokens, low-confidence words (`< 0.50`), and deliberate silent pauses (`>= 0.80s`).
   - Re-verify protected source audio SHA-256 after alignment completes.
