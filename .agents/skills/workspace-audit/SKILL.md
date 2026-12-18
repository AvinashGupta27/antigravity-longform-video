---
name: workspace-audit
description: >-
  Perform a strictly read-only inspection of the host environment, installed tools,
  and an optional external user workspace before installing dependencies or creating files.
---

# Workspace Audit Skill (Strictly Read-Only)

Use this skill first whenever onboarding onto a machine or checking an existing user project directory. **Never** create, modify, delete, install, or download anything during this skill.

## Steps

1. **Inspect Repository State (Read-Only):**
   - Read `README.md`, `package.json`, and `docs/ROADMAP.md` to confirm which phases are currently implemented.
   - Run `git status` if inside a Git checkout.
2. **Probe Host Runtimes Read-Only:**
   - Check Node.js (`node -v`, requires `>= 20.19.0`), npm (`npm -v`), and Git (`git --version`).
   - Check optional downstream tools without installing them: `ffmpeg -version`, `ffprobe -version`, `python --version`, and NVIDIA GPU availability if needed for alignment.
3. **Inspect Existing External Project Directory (If Provided):**
   - Confirm `<USER_PROJECT_DIR>` is physically outside `antigravity-longform-video/`.
   - List existing `project.config.json`, `style.override.json`, `.protected-manifest.json`, `voiceover/`, and `assets/registry/`.
   - Never print `.env` files, secrets, or private narration text.
4. **Report Findings & Wait for Approval:**
   - Summarize installed vs. missing tools, existing protected files, and recommended next actions.
   - Ask explicit user confirmation before running any installation or setup step.
