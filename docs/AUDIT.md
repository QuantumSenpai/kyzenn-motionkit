# Phase 2A entry audit

Historical snapshot. Phase 2B added scoped Swift processing, review and conversion, CEP diagnostics and imports, and UXP companion controls. Adobe execution remains unverified. Browser Media and Doctor retain simulations.

All 79 commands started MOCK_ONLY for native output. No host mutation handlers. The matrix records current coverage.

| Surface | Existing behavior | Integration gap |
| --- | --- | --- |
| Home, navigation, profiles, pins, search, shortcuts | IMPLEMENTED locally | Project, suggestions, counts, warnings and host selector hardcoded |
| Motion, Figma, curves | IMPLEMENTED canvas, numeric controls, clipboard, saves | Illustrations only, four simulated layers, no key reads, transform or expression checks |
| Reels | IMPLEMENTED local thumbnails, crop, timing, order, planner, styles | 160 synthetic entries, no Adobe media identity. Browser file inputs, canvas decoding, object URLs and large stills unsuitable as host sources |
| Typography | IMPLEMENTED split, cue controls and previews | Browser fonts and Intl segmentation need host validation. Subject matte needs external processing |
| Library and workflows | IMPLEMENTED local storage, JSON validation, palette, ordered review | No executor. Speaker files are thumbnail stand-ins. Repeated plan checks, unrestricted aggregate work and untrusted saved settings need execution gates |
| Media and Doctor | MOCK_ONLY simulated queues and reports | No downloads, media worker or project scan. Keep out of native execution |
| Settings and player | IMPLEMENTED local controls | Preview fps, quality, browser storage, dialog, animation frames, IntersectionObserver and clipboard are not UXP contracts |
| CEP and UXP | PARTIAL shells | Version probe only and separate planner. Reuse registry, timing and validation. Keep UXP native DOM |
