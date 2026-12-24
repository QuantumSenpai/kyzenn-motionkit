# Known issues

| Severity · status | Reproduction and environment | Impact and resolution |
| --- | --- | --- |
| High · BLOCKED | Try loading dist/cep on this Mac with unsigned loading disabled | Live CEP and ExtendScript unverified. Use a signed package or authorized development environment. No Adobe settings changed |
| High · BLOCKED | Try opening dist/uxp/manifest.json with UXP Developer Tool | Developer Tool not found. Install through Adobe in an authorized environment, then load and test with Premiere 26 |
| Medium · PARTIALLY VERIFIED | Run npm run bench and compare forced-GC samples | Heap increased by 194,108 bytes across 12 samples. Node and listener counts stayed flat. Longer soak and heap allocation profiling needed before asserting stability |
| Medium · UNSUPPORTED | Open the Premiere package expecting the full editor | Native controls for selected media and new sequences only. Verify rendering, localized component identification, ticks and separate undo actions |
| Medium · PARTIALLY VERIFIED | Import very large or uncommon media, change machines or reload | Browser codecs govern thumbnail decoding. Only a still frame represents a video. Local files and matte images need re-selection. Use supported small proxies for demos |
| Low · PARTIALLY VERIFIED | Play compound workflows in the browser | Layers preview supported visual recipes. Curve and quick layer steps appear in the execution plan only. Procedural previews and sample timing are illustrative. No render-fidelity claims |
| Low · UNTESTED | Use custom fonts, extreme aspect ratios or dense scripts in CEP | Check actual font fallback, text wrapping, clipboard and numeric editing in the target host. Use the curve value field when system clipboard access is denied |
| High · UNTESTED | Any native write | State readback is partial. Interrupted JSX or UXP creation can leave changes. Inspect the document, undo affected steps individually, then refresh. Never retry a pending operation |
| Medium · PARTIAL | Apply motion to complex properties | No 3D, expressions, roving keys, moving anchor/scale/rotation compensation, custom spatial paths or locked/hidden layers. Loops add linear repeats with matching endpoints. Blur sets switches. Reverse order requires contiguous layers |
| Medium · PARTIAL | Generate a reel, type or Figma design | Illustrative layouts, flat card shadows, layer motion instead of a 3D camera, approximate spatial easing and text document keys. No glyph coverage guarantee, automatic mattes or exact browser parity. Project still names and IDs identify originals, thumbnails are illustrations |
| Medium · PARTIAL | Workflow with dependencies | Literal per-step parameters only. No result binding, recursive actions, mid-command cancel or atomic rollback. Precompose separately. Refresh after changing project or selection |
| Medium · BLOCKED | Media, diagnostics and subject workflows | Worker, culling, download, FFmpeg, proxies, video analysis and filesystem diagnostics deferred to Phase 2B |
