# NOTICE

**Long-Form Video Production with Antigravity (`antigravity-longform-video`)**  
Copyright 2026 Contributors to `antigravity-longform-video`

Licensed under the Apache License, Version 2.0 (see [`LICENSE`](./LICENSE)).

---

## Independence & Trademark Disclaimer

- This project is an **independent open-source framework**.
- It is **not** an official Google product, **not** affiliated with or endorsed by Google LLC, and **not** an official Remotion product or affiliated with Remotion AG.
- References to Antigravity, ChatGPT, Remotion, WhisperX, and FFmpeg describe compatibility or integration targets and remain the trademarks or property of their respective owners.

---

## Separately Licensed External Software (Not Bundled)

Future phases integrate with external software installed separately by the user. Each tool retains its own license and terms:

1. **Remotion (`remotion`, `@remotion/cli`, etc.):** Subject to the **Remotion License** (Source-Available; free for individuals, non-profits, and companies with up to 3 employees; paid Company License required for larger commercial teams). Users must verify their own eligibility before installing or using Remotion.
2. **FFmpeg & FFprobe:** Installed separately by the user. Builds vary (LGPLv2.1+, GPLv2/v3, optional proprietary/non-free codecs). Users must inspect their chosen build's configuration and license terms.
3. **WhisperX & PyTorch / Model Weights:** Optional and separately installed in an isolated Python virtual environment. Underlying ASR and phoneme-alignment model weights (such as Faster-Whisper / CTranslate2 / wav2vec2 / pyannote) carry their own upstream licenses and access terms.
4. **Third-Party Animation or Audio Repositories:** Not automatically redistributed by this repository. Any optional external assets or packages must be verified individually by the user.


---

## Bundled Third-Party Fonts

The repository includes unmodified Inter and JetBrains Mono variable WOFF2 font files under the **SIL Open Font License 1.1**. Exact license texts, copyright notices, upstream provenance, source commit, file hashes, and script coverage are recorded in [assets-bundled/fonts/FONT_SOURCES.md](./assets-bundled/fonts/FONT_SOURCES.md) and beside each font family. These font assets retain their own licenses and are not relicensed under Apache-2.0.


---

## Separately Licensed Framework Dependencies

The project pins React 19.3.1 and React DOM 19.3.1 (MIT), TypeScript 7.0.2 and its React type definitions (Apache-2.0 / MIT as specified by each package), and Remotion 4.0.550. Remotion is governed by its own source-available license and eligibility terms; it is not relicensed under Apache-2.0. Review the [Remotion pricing](https://www.remotion.dev/pricing), [license FAQ](https://www.remotion.dev/docs/license/faq), [terms](https://www.remotion.dev/docs/terms), and [v5 license changes](https://www.remotion.dev/docs/license/5-0-changes) before upgrading or using in a commercial organisation.
