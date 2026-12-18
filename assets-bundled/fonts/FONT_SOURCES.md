# Bundled Font Sources and Provenance

The repository bundles unmodified variable WOFF2 files for local-only loading. No font is fetched at render time.

| Family | Font version | Weights | Subsets | License |
|---|---:|---:|---|---|
| Inter | v21 | 100–900 | Latin, Latin Extended | SIL Open Font License 1.1 |
| JetBrains Mono | v24 | 100–800 | Latin, Latin Extended | SIL Open Font License 1.1 |

## Pinned source

- Distribution repository: [fontsource/font-files](https://github.com/fontsource/font-files)
- Exact source commit: `a28051ce770906e5d1db643df31be8782c883c78`
- Inter upstream: [rsms/inter](https://github.com/rsms/inter) and [Google Fonts family entry](https://github.com/google/fonts/tree/main/ofl/inter).
- JetBrains Mono upstream: [JetBrains/JetBrainsMono](https://github.com/JetBrains/JetBrainsMono) and [Google Fonts family entry](https://github.com/google/fonts/tree/main/ofl/jetbrainsmono).
- The exact SIL OFL 1.1 license texts and copyright notices are included beside each family's files.

## Integrity

Each asset has a byte length, SHA-256 digest, source path, and source Git blob SHA-1 in [font-manifest.json](./font-manifest.json). The source commit and file blobs are pinned. Font updates require an intentional provenance, version, license, and hash review.

## Script coverage

Only Latin and Latin Extended subsets are bundled. Inter and JetBrains Mono do not supply Devanagari, Arabic, CJK, or every other writing system. Unsupported glyphs fall back to fonts installed on the host system. This bundle is not a multilingual font pack.

## Loading

- [fonts.css](./fonts.css) uses local relative WOFF2 URLs only.
- `getBundledFontStylesheet()` returns its CSS text.
- `getBundledFontStylesheetPath()` returns its local path.
- `verifyBundledFonts()` checks every bundled file against its SHA-256 and byte length.
