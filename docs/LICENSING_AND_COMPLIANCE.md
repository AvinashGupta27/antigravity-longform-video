# Licensing and Compliance Policy

`antigravity-longform-video` enforces strict separation between original Apache-2.0 framework code, separately licensed external software, and user-acquired media assets.

---

## 1. Framework Code License

- All original source code, documentation, and `.agents/` workflow definitions in this repository are licensed under the **Apache License, Version 2.0** ([`../LICENSE`](../LICENSE)).
- This repository is an **independent project** and is **not** an official Google or Remotion product ([`../NOTICE.md`](../NOTICE.md)).

---

## 2. Separately Licensed External Software (User-Installed)

These software packages are dependencies or future external tools, not Apache-2.0 framework code. Their licenses and terms remain separate:

1. **Remotion (`remotion` and `@remotion/media`):**
   - This repository pins Remotion **4.0.550** and the matching `@remotion/media` **4.0.550** package. Keep all Remotion packages on the same exact version; the media package is not relicensed under Apache-2.0.
   - Remotion's official FAQ and pricing pages define Free License eligibility and Company License requirements. Verify the current terms and eligibility before using Remotion commercially: [pricing](https://www.remotion.dev/pricing), [license FAQ](https://www.remotion.dev/docs/license/faq), and [terms](https://www.remotion.dev/docs/terms).
   - Remotion 5.0 has separately announced upcoming license changes; those terms apply when upgrading to v5. Do not upgrade the pinned v4 packages without reviewing the v5 terms and migration requirements: [v5 license changes](https://www.remotion.dev/docs/license/5-0-changes).
   - The Remotion CLI/Studio and rendering adapter are not installed or configured in this phase.
2. **FFmpeg & FFprobe:**
   - Installed separately by the user; **never** redistributed inside this repository.
   - Different FFmpeg builds carry different licenses (LGPLv2.1+, GPLv2/v3, or builds with optional proprietary/non-free codecs). Users must verify their local FFmpeg build configuration (`ffmpeg -version` / `LICENSE`) for commercial distribution compatibility.
3. **WhisperX & Python Dependencies (Optional):**
   - Installed separately in an isolated Python virtual environment.
   - Underlying ASR, VAD, and forced-alignment model weights (Faster-Whisper, CTranslate2, wav2vec2, pyannote) carry their own upstream licenses, gated access requirements, and usage terms that users must review individually.

---

## 3. Third-Party Repositories & External Assets

- **No Automatic Redistribution:** Third-party animation repositories, skill collections, or audio toolkits are **not** vendored or redistributed automatically in this repository.
- **No Unverified Bundled Media:** No stock footage, photographs, background music, or downloaded sound effects (such as Mixkit or Freesound files) are included as starter fixtures. Starter fixtures use synthetic data only.
- **Self-Hosted Fonts (`assets-bundled/fonts/`):** Inter and JetBrains Mono variable WOFF2 files are bundled under SIL OFL 1.1 with exact license texts beside each family. Their pinned source commit, per-file SHA-256 hashes, upstream attribution, versions, and subset coverage are recorded in [FONT_SOURCES.md](../assets-bundled/fonts/FONT_SOURCES.md). Font files retain their own licenses and are not relicensed under Apache-2.0. Additional fonts require the same provenance, license, and hash review before bundling.

---

## 4. User Asset Acquisition & Rights Rules

1. **Public Accessibility != Reuse Rights:** Never assume an image, video, screenshot, logo, font, or sound effect is free to reuse or monetize simply because it is publicly viewable on the internet.
2. **Mandatory Verification Metadata:** Every media or audio asset registered in an external workspace must record:
   - Canonical source ID & source page URL
   - Creator / rights holder
   - Exact license name & license URL
   - Saved offline license snapshot (HTML/PDF)
   - Commercial use flag & attribution text (if required)
   - File SHA-256 checksum
3. **Memes & Internet References:** Memes, reaction clips, and viral internet screenshots default to `UNVERIFIED` and are **blocked** from production timelines until a human reviewer explicitly documents rights/fair-use assessment and approval.
4. **Audio Hygiene:** Exclude all background music or SFX lacking verified provenance. Preserve original voiceovers unmodified.
