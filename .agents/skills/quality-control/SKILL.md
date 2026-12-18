---
name: quality-control
description: >-
  Verify syntax, security invariants, 720p preview renders, audio loudness, visual
  frame quality, and mandatory human approval before any final export.
---

# Quality Control Skill

Use this skill before signing off on any code change, `720p` preview, or final master render.

## Steps

1. **Run Automated Foundation & Integrity Checks:**
   - Run `npm run check:syntax` and `npm test` inside `antigravity-longform-video/`.
   - Run `verifyAllProtectedFiles()` on `<USER_PROJECT_DIR>/.protected-manifest.json` to confirm all original voiceovers and locked assets remain byte-identical.
2. **Enforce Preview-First Resolution Gate (When Rendering Is Active):**
   - Render review previews at `1280×720` (`30 FPS`) into `<USER_PROJECT_DIR>/previews/`—never render unapproved drafts at `1440p` or `4K`.
3. **Inspect Actual Media & Frames (When Rendering Is Active):**
   - Verify stream metadata (`ffprobe`: resolution, `30 FPS`, frame count, codec, `48 kHz` stereo audio).
   - Run FFmpeg `blackdetect`, `freezedetect`, `silencedetect`, and `ebur128` loudness/true-peak checks (honoring the project's configured mastering profile and deliberate silent pauses).
   - Extract representative still frames and inspect them visually for contrast (`>= 7:1` on light grounds), safe margins, and zero text overflow.
4. **Mandatory Human Review Gate:**
   - Present concise QC findings (`PASS` / `WARNING` / `FAIL` / `NOT TESTED`) and wait for explicit human approval of the `720p` preview before starting any final high-resolution export.
