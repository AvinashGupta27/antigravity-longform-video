---
trigger: model_decision
description: Apply whenever researching, selecting, verifying, registering, or bundling fonts, images, stock video, memes, sound effects, music, or third-party tools.
---

# Licensing and Asset Provenance Rules

1. **Public Accessibility Is Not Permission:** Never assume an image, video, meme, screenshot, font, or sound effect can be reused or monetized simply because it is publicly accessible online.
2. **Separate Tool Licenses:** Disclose that Remotion (Remotion License; paid Company License for commercial teams `> 3`), FFmpeg (check build GPL/LGPL/codec flags), and WhisperX/model weights are separately installed and governed by their own licenses.
3. **No Automatic Repo Redistribution:** Do not vendor or redistribute external animation repositories, unverified SFX archives, or starter stock/SFX files. Starter fixtures must remain synthetic only.
4. **Verified Fonts Only:** Bundled fonts must carry verified redistribution rights (such as `SIL OFL 1.1` or `Apache-2.0`) and ship alongside their `.LICENSE.txt` files.
5. **Strict Media & Audio Clearance:**
   - Every visual or audio asset must record canonical source ID, source URL, creator, license name/URL, commercial-use status, attribution requirement, offline license snapshot, and SHA-256 checksum.
   - Exclude all background music or SFX lacking verified provenance.
   - Memes and internet reaction references default to `UNVERIFIED` and require explicit human review before any production use.
6. **Check Existing Assets First:** Run duplicate detection against the workspace asset registry before downloading any external file.
