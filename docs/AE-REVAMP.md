# MotionKit revamp | Open the panel and edit

Use the shared brief with **one** phase at a time. R1–R3 follow the original Phase 2 local handoff. They replace the earlier recommendation to proceed directly to release. These are implementation prompts, not claims of working Adobe features.

## Shared brief for every session

> Work in kyzenn-motionkit. Read AGENTS.md, the latest PROGRESS.md checkpoint, git status, this brief and the requested phase. Preserve all tracked and untracked work, saved presets, pins, workflows, shortcuts and user settings. Follow the relevant [implementation fixtures](IMPLEMENTATION-PROMPTS.md#reference-tasks-and-acceptance-fixtures) and [product requirements](MOTIONKIT-PLAN.md). Implement the requested phase, run its tests and record results and remaining blockers. No Adobe launch, installed-folder edits, security changes, production projects, publication or push. The owner runs all real Adobe checks in disposable projects.
>
> Use [REA evidence](JERRYFLOW-STUDY.md#rea-evidence-and-limits) to trace each relevant JerryFlow control from label to saved parameters, CEP call, host action and affected frames. Check the supplied source where the static graph ends. Follow [Craft Anything](https://github.com/storytold/craft-anything)'s Study → Build → Check → Ready process. Compare each finished path with the reference task using rendered screenshots, click counts, editable output and undo. Use original MotionKit design, code and preview assets. Preserve the Preact panel, CEP/ES3 bridge, separate Premiere UXP panel and local companion. Prefer existing components and tests.

## What the owner actually saw

The JerryFlow screenshot shows Effects selected in a labeled side rail. Presets, Effects, Shakes and Assets are visible together. Shakes shows Presets and Custom, paired named buttons, Squeeze Y selected, a tall preview and settings for flash, comp time, speed and strength. The editor can compare choices without leaving the page.

MotionKit shows seven navigation choices, repeated error messages, a workspace selector, three quick actions including Multiplayer cursor, and large Editorial Photography and Figma Playground pins. The Motion Graphics workspace puts design examples ahead of daily editing. The owner also sees **Bridge unavailable**. The panel shell loaded. Successful communication with the JSX dispatcher remains unconfirmed.

The goal is a working editing surface. An editor should find Pre-compose, Curves, Shakes, One Frame, Transitions and Text without guessing a workspace, typing a search or browsing templates. Figma remains available under Library → Design. Do not erase an existing user's pins to accomplish this.

## R1 | Restore AE communication and put daily tools first

> Start by reproducing the owner's error. Compare the installed CEP directory read-only with dist/cep before rebuilding. They matched at planning time. Check hosts/cep/CSXS/manifest.xml, hosts/cep/build.mjs, generated host.jsx, src/bridge.ts and hosts/cep/host.jsx. The manifest points to ./host.jsx. The client calls KyzennMotionKit.dispatch. An empty response and “EvalScript error.” currently produce the same message. Do not infer a missing comp, file, permission or plugin from those symptoms.
>
> Add a bounded read-only startup diagnosis. Distinguish CEP absent, unsupported version, no evalScript response, JSX namespace or dispatch missing, dispatcher exception, malformed reply, valid host with no comp and valid comp with no selection. Verify generated ES3 initialization and global visibility in the intended scripting engine. Check the installed and packaged versions, not just source paths. Use only fixed, trusted probes. Fix the demonstrated cause where reproducible. Keep refresh read-only. Never retry a write, interpolate user scripts, relax host checks or switch a disconnected CEP panel to demo.
>
> Replace the duplicated error panels with one compact status line, Refresh and expandable sanitized diagnostics. Failed inspection should never suggest Undo. Reserve uncertain-write recovery for an actual mutation attempt. Show “Selection unknown” until a valid snapshot arrives. Allow browsing and local preview offline. Disable actions requiring unavailable context and say what is missing.
>
> Replace Home as the default AE landing view with **Main**. Surface **Main · Curves · Effects · Text · Color** as primary destinations. Keep Library and Settings accessible and put Reels, Figma, Media, Doctor and Workflow in named secondary locations. Make Shakes, Transitions and One Frame visible shortcuts on Main. Keep Cmd/Ctrl+K optional. Review src/state.ts, main.tsx, workflow.tsx, motion.tsx and effects.tsx. Preserve existing profile edits and migrate navigation without remapping saved commands by tab index.
>
> Main should show compact groups for Pre-compose, adjustment, null, text, solid, fit/fill, center anchor, rotate, flip, trim, freeze, stagger and keyframes. Connect proven routes, separate plan-only actions with clear labels and keep unsupported commands out of the primary action grid. Show selected layers and timing once. Provide a working keyboard path and preserve focus across refresh.

**R1 acceptance.** Test every startup branch, a late callback, duplicate Apply, stale selection and failed read-only refresh. Verify packaged CEP against simulated replies. Capture Main at 280 × 360 and wide layout, connected and disconnected. From Main, one click opens Curves or Shakes. No default template gallery. Give the owner the exact candidate build ID and [smoke steps](VERIFY.md). Owner checks a new 2D comp, selection count, 45° rotation, native readback and Undo. If host communication remains unresolved, record it and continue safe local UI work. Release remains blocked.

## R2 | Build the editing experience and real native treatments

> Use the shared brief. Start with **Effects → Shakes → Squeeze Y** as a complete vertical slice. Replace the single Treatment dropdown in src/effects.tsx with visible labeled choices. The first ten existing choices include Kick, Handheld and Recoil. Their presence in the UI does not prove native application. Add distinct recipes only when the preview, parameters and actual effect agree. Make all categories use the same selection, settings and preview behavior.

### Layout to implement

| Wide panel | Controls and behavior |
|---|---|
| Compact left rail | Labeled primary destinations. Use original restrained icons and one high-contrast accent. Keep AE's own title bar. Remove the duplicate large brand header. |
| Top of Effects | Presets, Effects, Shakes, Transitions, Assets. Keep selected tab and scroll position when comparing treatments. |
| Center | Presets / Custom, then a two-column grid of short named buttons. Keep the selected recipe highlighted. Put essential controls directly below the grid. |
| Right | One reusable preview, portrait for vertical edits and aspect-fit for other footage. Show loop, pause, scrub, frame count and source. Use a local sample or user-selected media. Label simulated previews clearly. |
| Bottom | One concise target and provider summary plus one explicit Apply action. Keep the current AE time and actual comp FPS distinct from preview playback rate. |

> At 240–329 px use a compact labeled switcher, paired buttons where they fit, a collapsible inline preview and accessible settings. At 330–619 px use a full-width grid and preview above or below it. Starting at 620 px use split view when labels and controls fit. Collapse the rail before shrinking text. Respect available height. At 280 × 360 keep the selected tool, target, strength and primary action reachable without navigating away. No horizontal page scroll, floating overlays over inputs, giant cards or decorative animation.
>
> Hover or keyboard focus previews a choice temporarily. Click or Enter selects it. Leaving restores the persistent choice. Apply alone edits Adobe. Keep speed and strength independent with numeric entry, reset and local live feedback. Include Start, Playhead and End placement, duration in frames, Add Flash off by default, seed, direction, decay, blur and edge handling where relevant. Custom exposes editable X/Y envelopes, Save As and favorite. Keep the last values per recipe. Never trigger a host write during drag, hover, tab change or preview playback.

### Deliver in this order

1. **Shakes.** Implement Squeeze Y using distinct vertical compression and recovery. Then Squeeze X, Basic, Quick, Wave, Wave V2, Bounce In/Out, Warp, Lens, Invert, pixel hit, dark/white flicker, Kick, Handheld and Recoil. Make each visibly distinct. Keep flicker opt-in and respect reduced motion. A 12-frame shake on [40,100) at playhead 65 starts at 40, 65 or 88. Return to neutral. Verify deterministic output after save and reopen.
2. **One Frame and transitions.** Pixel, negative offset, flash, glow, 2/4/6-frame bursts, push, whip, zoom and blur. One frame at 60 fps on frame 120 occupies [120,121). A centered eight-frame cut at 100 covers [96,104). Verify neighboring frames, scope, stack order and handles. Expose outgoing and incoming separately.
3. **Curves and Main.** Put saved curve thumbnails, editable handles, numeric controls, incoming/outgoing/both and instant reset together. Add user favorites and copy/paste. Preserve adjacent key sides. Complete safe trim grouping and one-per-layer adapters. Expand only eligible unchanged wrappers in a duplicate parent after provenance and undo tests. Keep original sources.
4. **Text and Color.** Editable word punch, tracking, masked slide, blur settle, typewriter and karaoke. Expose timing, stagger, font, fill, stroke, accent, swatches and safe margins. Keep plain captions separate. Preserve graphemes and existing user styling outside the selection.
5. **Presets and Assets.** Local favorites, search, preview, recent tools and repeat with fresh selection validation. Distinguish same-name effect, FFX and saved recipe. Preserve Figma, reels and photo tools through Library. Keep Premiere review, beats and Hinglish exports accessible in their existing host.

> For each creative action trace registry → validation → packaged dispatcher → native layer or property → readback → Undo. Implement missing native routes individually. Use AE-native editable effects, animators, controls and keys that work after closing MotionKit. Show adjustment-stack scope before applying. Keep Built-in only as the portable default. Prefer installed and Require chosen must resolve against actual host inventories. Verify BCC, Sapphire and Deep Glow separately by host, version, parameter type and render. Never present a mock plan as success. Keep unverified writes isolated in an owner test candidate and unsupported routes disabled in the normal build.

**R2 acceptance.** Main → Shakes → Squeeze Y takes two clicks to select. Strength, Speed, placement and preview stay together. A third explicit click applies when eligible. Compare with the reference at matching content dimensions and at narrow dock widths. Submit before/after captures, keyboard paths, a per-treatment status list and owner fixtures. A grid of renamed presets with identical output fails.

## R3 | Optimize, validate and prepare the owner release

> Use the shared brief. Profile the packaged panel before optimizing. Reuse one active preview, stop hidden playback, release old media and object URLs, cancel obsolete preview work and bound thumbnails. Coalesce drag feedback to animation frames. Keep media decoding and analysis outside the host command path. Avoid overlapping polling, full-panel rerenders on slider ticks and repeated inventory scans. Validate bridge inputs, imported data, file scopes and loopback authentication. Preserve manual edits on timeout or cancellation.
>
> Run the existing unit, build, package, browser, interaction, media, benchmark and stability checks. Use a dedicated localhost Browse tab. Check 240, 280, 320, 360, 420, 560, 800 and 1200 px, short heights and Premiere at 240 × 200. Measure 960 navigation clicks against the prior 17.1 ms p95 browser result. Target ≤20 ms p95 navigation and ≤33 ms p95 interaction on comparable 60 Hz hardware. Run a 15-minute soak with repeated shake changes, drags, preview toggles and job cancellation. Report heap trend, timers, listeners, dropped frames and long tasks. Repeat with reduced motion. Browser results cannot certify Adobe latency.
>
> Prepare a local candidate, exact build identifier, checksums, rollback instructions and a short owner test sheet. Separate AE, Premiere and companion readiness. Verify the candidate matches the installed copy before interpreting owner feedback. Never overwrite the installed panel automatically. Prioritize AE 26.5.0 on the owner's Mac. Record unsupported versions and signing requirements. Do not infer all AE 2026 versions work from one build.

**Owner release gate.** Verify bridge refresh, ordinary rotation and Undo first. Then compare Squeeze Y at two strengths, the one-frame boundaries, a transition, a saved curve, grouped trim and editable text. Close the panel, edit the native properties, save and reopen. Run built-in mode before each optional plugin. Record actual frame ranges, Undo count, provider, responsiveness and any crash or partial result. Keep blocked features explicitly unavailable. Only promote verified combinations.
