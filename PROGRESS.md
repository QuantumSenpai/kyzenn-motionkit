# MotionKit · Phase 2A checkpoint · 24 December 2026

**PARTIAL · real Adobe verification BLOCKED**. No production project, original media, security settings or Adobe installations touched. No publish or push.

## Completed locally

- [Audit](docs/AUDIT.md) and [matrix](docs/COMMANDS.md) cover all 79 IDs. AE 20 IMPLEMENTED and 59 PARTIAL. No registered ID exclusively uses a mock. Premiere 18 PARTIAL, including 16 styles sharing a single cuts builder, and 61 UNSUPPORTED. Media and Doctor simulations are browser-only.
- CEP detection, refresh, validated ES3 dispatcher, context checks, per-step undo cleanup, cancellation between steps and panel integration. Motion, easing, recipe descriptions, grapheme-safe text, supplied alpha mattes and existing project stills. UXP inspection, file picker, bin, marker and isolated new-sequence operations. See [architecture](ARCHITECTURE.md).
- Strict TypeScript, three builds, CEP syntax and manifest checks passed. 24 Node checks and 10 Chrome groups passed, 0 failed. Eight rates, 53 generator descriptions, sign and direction of easing, bounded procedural error, interrupted writes, stale context, duplicate requests, macro cancellation and native-shaped fixtures. Synthetic objects cannot verify Adobe behavior.
- OpenCode Browse localhost preview and disconnected CEP. Rechecked 240 px after fixing status duplication and header crowding. Isolated Chrome automation covered 128 layout probes, disabled disconnected Apply, synthetic CEP routing and the UXP stub. No measured overflow, external application requests or console errors.
- Chrome 158, 960 packaged CEP navigation clicks. Next frame callback median 16.7 ms, p95 17.2, max 17.7. Idle task 2.22 ms over 2 s, zero layouts. Forced-GC heap 3,045,144 → 3,239,252 B, 591 nodes and 94 listeners. Local preview playback 30 clock changes/s. No host latency, thermal or long-term stability claims. Both test servers stopped.
- Context Mode session snapshot 23,371 B saved of 235,687 B (9.9% of covered calls).

## Remaining and next step

Zero AE and zero Premiere commands verified in Adobe. [Compatibility](COMPATIBILITY.md) records versions, installation blockers and first disposable tests. First establish an approved CEP load and verify the read-only context against a new 2D comp. Test 45° rotation, read back and Undo. With UDT, check Premiere context, marker tick and Undo on a disposable sequence. Record observed results, host timing and generated layers before expanding coverage. Review [limitations](KNOWN_ISSUES.md) for partial recipes, protected properties, lock visibility and macro recovery. Leave media automation, filesystem analysis and distribution signing outside this checkpoint.

## Phase 1 · historical browser baseline

**Browser frontend VERIFIED · Adobe integration PARTIALLY VERIFIED.** The project is local. No push, publishing, host mutations, security setting changes or backend processes.

### Completed

- Home groups, profiles, pins, recent tools, a keyboard palette, workflow builder, local presets, versioned JSON, brand controls and safe zones.
- Interactive cubic and procedural easing, 17 quick tools, 16 reel styles, 20 Figma previews and 16 typography recipes. Custom ratios, batch editing, timing planner, deterministic variations and thumbnail import.
- Six simulated Media Dock sections and 14 demo diagnostic categories. Shared host contracts and distinct CEP and UXP packages.

### Checked

- Strict TypeScript and all three builds passed. 11 unit tests passed, 0 failed. Nine Chrome test groups passed, 0 failed. All eight sections checked at widths 240, 280, 320, 360, 420, 560, 800 and 1200 with heights 360 and 900. No measured horizontal overflow, console errors or external application requests in the final run.
- OpenCode Browse inspected each primary section, keyboard search, workflows and live controls. Fixed stretched curve handles, palette autofocus, label wrapping, missing CSS length units and wide action grouping. Confirmed actual X1 changes by dragging. English, Bengali and Hindi rendered together. [Screenshots](docs/qa/) include 280, 360, 420 and 800 px.
- Isolated Chrome 158, packaged CEP page at 360 × 760, 960 synthetic navigation clicks. Click to next animation-frame callback measured median 16.7 ms, p95 18.0 ms and max 18.8 ms. Balanced reel playback updated the displayed clock 30 times/s over two seconds. Idle renderer task time 1.47 ms over two seconds, zero layouts. These are browser proxies, not input-to-paint, system CPU, thermals or native-host measurements.
- Forced-GC heap samples ranged from 3,135,132 to 3,319,108 bytes with 584 nodes and 98 listeners throughout. Heap stability remains PARTIALLY VERIFIED. Gzip sum for all packaged files including images was 408,108 bytes preview, 408,413 CEP, 3,857 UXP.
- [Context Mode snapshot](docs/qa/context-mode.md) reports byte savings for covered calls only.


## Phase 2B · recovery
Rechecked 79 IDs and bundle versions. UDT absent and CSXS.12 debug key unset. Prepared disposable smoke steps, added guarded CEP marker, scan and import routes and Premiere rotation variation on new clips. Host execution remains blocked. Next build the scoped local companion.
- Swift companion source now includes authenticated loopback, tool discovery, scoped jobs, single-video format checks, direct conversion and proxy arguments. Tool probes found FFmpeg/FFprobe 9.0.2 and yt-dlp 2026.08.19. Real network download remains untested. Next verify processing with synthetic local assets.
- Debug ARM64 run passed local hardware H.264/HEVC, ProRes LT/422/proxy, MOV remux, 4 photos and 3 silent videos, original hashes, queue cancellation and restart. Added event review, assigned folders and export, production CEP Media Dock and measured Doctor findings. Next test packaged controls and the 160-file workload.
- Connected Browser QA and OpenCode Browse to real localhost jobs with disposable sources. Passed 28 Media and Doctor width probes at 280, 360, 420, 800 px. A malformed VFR fixture had a packet later than its reported duration. Kept strict validation and regenerated it without reordered frames. UXP companion controls and import readback are implemented, Adobe UNTESTED.
