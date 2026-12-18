# Asset Deduplication Specification (Planned — Phase 4)

> **Status:** Planned specification. Hash utilities are implemented in `cli/lib/protectedManifest.mjs`; the full registry and perceptual matchers are scheduled for Phase 4.

---

## 1. Pre-Download Duplicate Check Principle

The asset workflow **must search existing workspace resources before downloading anything**. Every asset lives in one canonical JSON registry (`<USER_PROJECT_DIR>/assets/registry/asset-registry.json`) with an auto-generated CSV export (`asset-registry.csv`).

---

## 2. Five-Layer Deduplication Strategy

1. **SHA-256 File Hashes:** Detect exact byte-identical files before copying or staging.
2. **Canonical Source IDs & Source URLs:** Normalize upstream identifiers (e.g., `platform:kind:id`) so the same item is never re-downloaded at a different resolution or mirror URL.
3. **Image Perceptual Hashes (`pHash` / `dHash`):** Catch cropped, resized, or re-compressed duplicate stills via Hamming distance matching.
4. **Video Metadata & Representative Keyframe Hashes:** Compare `ffprobe` duration/aspect ratio plus perceptual hashes at `15%`, `50%`, and `85%` of clip duration to catch near-duplicate shots.
5. **Audio Fingerprints & Normalized PCM Hashes:** Compare canonical decoded `16 kHz` mono PCM hashes / acoustic fingerprints (`fpcalc`) so MP3 vs. WAV transcodes of the same SFX or track are detected.
