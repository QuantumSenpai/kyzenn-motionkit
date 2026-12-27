# Compatibility · 24 December 2026

| Environment | Status | Evidence and limits |
| --- | --- | --- |
| macOS 27.2.1 arm64 | VERIFIED | Local versions from sw_vers, uname and bundle metadata |
| Git 2.55.0, Node 26.9.0, npm 11.19.1 | VERIFIED | Existing repo on main, dependency install, type check and tests |
| Ponytail 5.4.0, Context Mode 2.2.24 | VERIFIED | Installed skill, context recovery, indexing and search. Doctor passed D1–D11 |
| OpenCode Browse | VERIFIED | 0.1.5 initially, 0.5.2 after Codex-only registration. One stdio MCP entry, initialize and tools/list returned three MCP tools. CLI connected to Chromium via 127.0.0.1:19988 |
| Google Chrome 158.0.8127.108 | VERIFIED | Dedicated Browse tab and isolated Playwright Core tests. Tested built CEP HTML from disk. No nonlocal application requests observed |
| FFmpeg and FFprobe 9.0.2 | VERIFIED | Synthetic 32 px video piped through FFprobe. Both under /opt/homebrew/bin |
| yt-dlp 2026.08.19 | PARTIALLY VERIFIED | /opt/homebrew/bin/yt-dlp version only. No extraction or downloading |
| After Effects 26.5.0 | PARTIALLY VERIFIED | Installed app and CEPHtmlEngine 12.0.1.2. XML parses and paths exist. AEFT 26.5–26.9 panel, CSXS 12.0, file-based static page tested in Chrome |
| Actual After Effects loading | PENDING OWNER | 27 December 2026 read-only check supersedes earlier preference observations. CSXS.12 PlayerDebugMode reads 1. Unsigned CEP owner 0.2.0 has not been loaded in AE. No settings or installation changes. |
| Premiere Pro 26.0.0 | PARTIALLY VERIFIED | App installed. Manifest v5 with premierepro host and motionkit panel registration. Planner, inspection and transaction tests use synthetic objects only |
| UXP Developer Tool and actual loading | BLOCKED | Tool absent from standard app folders and Spotlight search. No installed plugin or host runtime test |
| Native effects and undo | UNTESTED | Zero project writes tested. See [command matrix](docs/COMMANDS.md) |

## Phase 2A evidence

Rechecked macOS arm64, Adobe bundle versions and both CEP engines on 24 December. No CSXS.12 PlayerDebugMode key. UXP Developer Tool absent in standard Applications folders and Spotlight. No host launch, project access, security changes or installations. Use an approved signed CEP deployment or authorized development profile. Adobe's [official UDT installation](https://developer.adobe.com/premiere/uxp/introduction/essentials/dev-tools/) uses Creative Cloud Desktop → All apps → UXP Developer Tools. Load `dist/uxp/manifest.json` in an authorized developer environment.

Used [Adobe CEP 12](https://github.com/Adobe-CEP/CEP-Resources/tree/master/CEP_12.x), [samples](https://github.com/Adobe-CEP/Samples), the [community AE scripting guide](https://ae-scripting.docsforadobe.dev/), [Premiere UXP](https://developer.adobe.com/premiere/uxp/) and [Adobe's January 2026 API declarations](https://github.com/AdobeDocs/uxp-premiere-pro-samples/blob/ac39550df29a27f6d8b42487422614d03273778c/sample-panels/premiere-api/html/types.d.ts). Context7 served current docs without exact target versions. [VideoTrack](https://developer.adobe.com/premiere/uxp/ppro-reference/classes/videotrack) lacks a documented lock getter. Existing tracks remain read-only.

| Target | Isolated input and expected result | Observed | Undo | Status |
| --- | --- | --- | --- | --- |
| AE 26.5.0 | Disposable square-pixel comp, one 2D layer. Refresh then rotate 45° | No approved loading path | Expect one group, untested | BLOCKED |
| Pr 26.0.0 | Disposable sequence, marker at playhead tick | UDT absent | Expect one transaction, untested | BLOCKED |

No other real host operation was attempted. JavaScript fixture and browser results belong in PROGRESS.md only. Verify host state and Undo for each command before changing its matrix status.

26 December 2026 · Bundle metadata still reports AE 26.5.0 and Premiere 26.0.0. No CSXS.12 debug key or UDT in /Applications. Loading remains owner-only. Neither application was started.

### AE R1 · CEP 0.1.1

The owner observed the previous panel shell running in AE 26.5.0 and an unavailable bridge. At the start of R1 the installed folder matched the previous local build. The new candidate passed packaged JSX registration and inspection in an isolated JavaScript engine, plus packaged panel tests with simulated CEP. The installed copy was only read. Real inspection, write readback and Undo remain pending the [owner smoke check](docs/VERIFY.md#r1-candidate-installation-and-first-edit).
