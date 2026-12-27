# MotionKit | Handoff to the next AI

**Current handoff → [AE-first revamp, three prompts](AE-REVAMP.md).** Start with R1. The earlier delivery plan below is historical. Retain its numbered fixtures and the [Phase 2 local handoff](../PROGRESS.md#phase-2-local-handoff--26-december-2026). The owner will perform all real Adobe testing.

## Three delivery phases

These phases describe the next delivery. Preserve the historical Phase 1 preview and Phase 2A/2B records in [PROGRESS.md](../PROGRESS.md). Existing work stays in place.

| Phase | Scope | Exit condition |
|---|---|---|
| **1. Backend and report fixes** | Fix existing host guards first. Then implement the local logic, validated contracts, host adapters and tests for tasks 01–10 in the order below. Keep new host writes inaccessible from the shipped panel. | Local tests and builds pass for completed slices. Record every unsupported operation and deferred host check. No Adobe execution or UI redesign. |
| **2. Frontend and security** | Connect the tested actions to the existing AE panel and the separate Premiere UXP panel. Implement favorites, shortcut conflicts, graph and palette editing, effect choices, placement previews, podcast audition, corrections and caption export. Audit the full data path. | Local UI and security checks pass. Disabled commands explain why. Provide an opt-in test build for the owner's disposable projects. |
| **3. AE 2026 release and owner testing** | Package AE first. Keep Premiere and the Swift companion independently versioned and report their readiness separately. Prepare installation, upgrade, recovery and uninstall instructions, a compatibility matrix and a manual checklist. | Deliver a local release candidate. Only mark a host build and feature verified after the owner reports success. No automatic install, publish or push. |

## Phase 1 prompt

Copy the following block into the implementation session.

> Implement **Phase 1 only** in kyzenn-motionkit. Read AGENTS.md and PROGRESS.md first, check git status and preserve existing work, including the three planning documents. Read the standing brief and Phase 1 work order in docs/IMPLEMENTATION-PROMPTS.md, then the relevant sections of docs/JERRYFLOW-STUDY.md and docs/MOTIONKIT-PLAN.md. Use the numbered fixtures below as acceptance criteria for the backend portions. Start with 1A and proceed through 1E, testing each slice before the next. Continue independent work if a host API is unproved. Record the specific limitation instead of inventing a provider mapping or simulating success.
>
> Work locally on backend logic, host adapters, shared contracts, regression tests and corresponding status docs. Preserve the historical preview-only mode. Do not redesign or wire up the frontend, expose new unverified writes, launch Adobe, install extensions, change security settings, touch live projects or publish anything. I will test the real hosts myself. Keep existing validation, authentication and undo protections in place throughout.
>
> Finish with the diff summary, local check results, completed and blocked work by task, and a concise owner test queue for Phase 3. Record progress in PROGRESS.md so another agent can resume at the first unfinished slice. Do not start Phase 2.

### Phase 1 work order

**1A · Fix current behavior first, task 01.** Establish a baseline with the existing test and build scripts. Reconcile historical reports with source before changing behavior. The 79 command IDs, shared preset validation, CEP dispatcher, UXP inspection and local Swift jobs already exist. Keep the distinction between implemented and verified. JerryFlow findings are regression scenarios for MotionKit, not proof MotionKit has the same bugs.

- AE currently targets 26.5–26.9 in hosts/cep/CSXS/manifest.xml. The environment check in src/bridge.ts requires a minor-version boundary, while the context check there and dispatcher in hosts/cep/host.jsx accept a prefix. Make them agree. Test 26.4, 26.5.0, 26.9, 26.10, 26.50, malformed values and 27.0. Keep the current target range until separate compatibility evidence exists. Check src/capabilities.ts, tests/native.test.mjs and tests/packages.mjs together.
- Premiere already compares signatures in hosts/uxp/panel.ts. In hosts/uxp/premiere.ts, addMarker awaits marker access, rechecks only the project and confirms only count. Revalidate sequence identity and exact playhead ticks after asynchronous preparation, immediately before the transaction. Reject occupied ticks, confirm the intended marker by time and label, and preserve project-only operations. Simulate switching sequences during the await and returning the wrong marker with the right count.
- Preserve CEP request deduplication, stale context rejection, undo cleanup and no demo fallback. Verify unchanged v1 preset loading and invalid inputs. Reconcile docs/AUDIT.md and KNOWN_ISSUES.md with current companion support without erasing historical results.

**1B · AE editing, tasks 02, 08 and 10.** Extend existing motion and curve logic. Preserve legacy pre-compose behavior. Plan grouped trim and individual timing, then test signed easing, untouched key sides, scoped brand colors and editable typography. Implement expansion eligibility first. Keep actual expansion gated until the owner verifies round trips on duplicates. Never delete source comps.

**1C · Effects, tasks 03 and 09.** Complete the built-in one-frame treatment first, then burst, transitions, shakes and glow. Share timing and seeded samples across preview data and host plans. Add per-host discovery and explicit provider resolution for built-in, preferred and required modes. Unknown BCC, Sapphire and Deep Glow mappings remain unavailable. Record exactly which metadata and rendered samples the owner must supply.

**1D · Podcast and captions, tasks 04, 05 and 06.** Extend the existing Swift job allowlist and scoped media handling for bounded audio analysis. Keep silence, uncertain speech and caption readability separate. Test multi-mic protection, cancellation, retained intervals, exact tick mapping, CSV decisions, Roman Hindi corrections and UTF-8 SRT. Use timed fixtures independently of speech provider availability. Keep automatic assembly and transcription status separate from review and export.

**1E · Beats and Premiere actions, task 07.** Reuse the time map and corrected marker path. Implement transient and grid decisions, collision handling, repeat protection and per-command capability checks. Inventory all shortcuts in the product plan. Separate local review actions, supported host operations and manual-only routes. Run the applicable local checks in the verification table and record pending host evidence.

## Phase 2 prompt

Copy this block into the next implementation session.

> Implement **Phase 2 only** in kyzenn-motionkit. Read AGENTS.md, the latest Phase 1 backend delivery in PROGRESS.md and git status first. Preserve all uncommitted and untracked work. Follow the standing brief, Phase 2 work order and acceptance criteria in docs/IMPLEMENTATION-PROMPTS.md. Use the relevant numbered fixtures, docs/MOTIONKIT-PLAN.md and docs/JERRYFLOW-STUDY.md. Treat the current code and tests as evidence of what actually works. Use Ponytail and Context Mode. Implement and verify the changes, rather than returning another plan.
>
> Design a minimal, responsive, keyboard-friendly editing panel that feels at home docked in After Effects 2026. Make the common path select → adjust locally → Apply. Keep the selected target, effect scope and action obvious at 240 px. Prioritize typing, dragging curves and scrubbing smoothly while background jobs run. Reuse Preact, existing controls and CSS in AE and the native UXP interface in Premiere. Keep saved workflows, profiles and shortcuts working. Avoid a framework rewrite.
>
> Connect supported Phase 1 features, harden security and test performance, accessibility and failure recovery. Distinguish local preview, review/export and verified host actions. Never wire private rehearsals or simulated adapters to production Apply. Keep the historical browser preview isolated. I will run Adobe tests myself. Do not launch Adobe, change its settings, install extensions, touch live projects, publish or begin Phase 3. Deliver local test builds, measured results and my manual test checklist.

### Phase 2 work order

**2A · Baseline and layout.** Record current tests and benchmark before editing. Inspect src/main.tsx, state.ts, ui.tsx, style.css and workflow.tsx plus hosts/uxp/panel.ts and index.html. Map each visible action to its real route, prerequisite and unavailable reason. Preserve existing tabs and discoverability. Start with a vertical edit at 280 × 360, then verify 240 px and wide docking before extending the pattern across the panel.

- Use a compact host and selection row, searchable commands and pinned tools, one active editor and one clear primary action. Show the target and scope beside Apply. Keep inactive options collapsed. No large hero, decorative cards, gradients, continuous animation or duplicate status banners. Use restrained neutral surfaces, one accent, readable labels, aligned numeric fields and text or icons alongside status colors.
- At 240–329 px use one column, a compact section selector and full-width editors. At 330–619 px pair short fields only when values fit. At 620 px and wider let the preview and inspector sit side by side where useful. At short heights collapse secondary previews before hiding controls. Keep focused inputs clear of the action bar. Preserve selection, scroll, draft values and focus during resize. No horizontal page scrolling.
- Support pointer, keyboard, exact numeric entry, reset, Escape to dismiss, visible focus, labeled icons and reduced motion. Preserve shortcuts only inside the panel. Never capture typing, IME composition or host shortcuts globally. Show immediate local feedback on drag. Only explicit Apply may request a host edit.

**2B · AE workflows first.** Follow tasks 02, 03, 08, 09 and 10. Reuse src/motion.tsx, type.tsx, library.tsx and settings.tsx. Surface pre-compose modes with original and resulting spans, selected graph sides, named palettes, text timing and safe areas. Keep legacy grouping available. Expansion is eligibility and explanation only. For effects expose one-frame versus burst, outgoing/incoming, shake seed and placement, glow and the three provider modes. Show the actual provider, affected layers, stack scope and frame interval before Apply. Use src/treatments.ts for resolution. Keep unsupported FFX, vendor mappings, isolated targeting and sampled-only native plans visibly gated. A favorite must resolve again after a provider change.

**2C · Premiere and long-form review.** Use hosts/uxp/shortcuts.ts for capability-aware command search. Connect scoped Dialogue and Music jobs to bounded review views using src/review.ts, rhythm.ts, markers.ts and captions.ts. Include keep, protect, undo, savings, before/after times, beat conflicts, Roman Hindi corrections and CSV/SRT export. Use existing authorized media access for audition where possible. Explain unavailable playback. Label quiet ranges as candidates and accept timed words for caption editing. Do not imply live transcription, automatic silence deletion, native caption creation or bulk marker writes where only planning exists. Test a two-hour synthetic result without mounting every row or retaining PCM in the panel.

**2D · Smooth interaction and recovery.** Preserve the visibility and intersection cleanup in src/player.tsx and the active-job checks in src/dock.tsx. Profile before adding optimization. Keep pointer feedback local and coalesce expensive preview updates to one per animation frame. Persist at gesture completion. Avoid rendering the entire panel per tick, synchronous media decoding, overlapping polls and host calls during drags. Stop hidden previews and unnecessary polling. Refresh once on return. Keep existing 15/30/60 quality modes with Balanced as the performance baseline.

Test delayed, missing, malformed and late CEP replies, double-click Apply, stale selection, panel close during a job, companion disconnect, invalid files and interrupted writes. Preserve the single in-flight guard. On uncertain write status, prevent replay, explain what to inspect and require fresh context. A timeout cannot establish that Adobe stopped. Cancel only at supported boundaries. Preserve unsaved local corrections and distinguish them from completed host edits.

**2E · Security and verification.** Keep security checks active throughout. Validate imported presets, names, numeric bounds and text at each trust boundary. Render imported content as data. Preserve fixed CEP dispatch, authenticated loopback, scoped asset IDs, fixed processing arguments and minimal UXP permissions. Test rejection without mutation. Keep tokens, paths and transcript contents out of diagnostics. Use the existing verification table below.

### Phase 2 acceptance

| Check | Local pass target |
|---|---|
| Layout | Inspect every section at 240, 280, 320, 360, 420, 560, 800 and 1200 px with 360 and 900 px heights. Include a 240 × 200 Premiere smoke check. No clipped actions, horizontal overflow, lost edits or keyboard traps. |
| Navigation | Repeat tests/performance.mjs under matching conditions. Historical Chrome baseline for 960 clicks was 16.7 ms median and 17.3 ms p95 to the next callback. Target p95 ≤20 ms on a comparable 60 Hz setup. Report median, p95, maximum and environment. This measures browser callbacks only. |
| Interaction | Measure 10-second curve drags, scrub, search and resize with and without an active job. Target p95 input-to-next-frame ≤33 ms at 60 Hz, zero host writes during gestures and no repeated panel-attributable main-thread tasks over 50 ms. Report misses and traces. |
| Stability | Run a 15-minute local soak switching tabs, opening and closing editors, resizing and canceling jobs. Check idle layouts, timers, listeners, DOM nodes and comparable post-GC heap samples. Investigate sustained growth, orphan polling, uncaught errors, duplicate writes or stalled controls. Record actual coverage. |
| Handoff | Run applicable build, unit, browser, media, package and benchmark scripts. Use one dedicated localhost Browse tab and document any fallback. Record before/after measurements, screenshots at narrow and wide widths, limitations and the exact owner checks in PROGRESS.md and docs/VERIFY.md. Keep native performance, crash stability and plugin compatibility pending owner confirmation. |

Use the same numbered fixtures for UI states. Test preview, disconnected, unsupported, ready, canceled, stale and partial-result states in both panel layouts. Cover keyboard focus, narrow widths, reduced motion and preview versus applied settings. Review src/bridge.ts, src/companion.ts, companion/main.swift, Engine.swift and both manifests. Check malformed requests, unauthorized loopback access, origin and token handling, path scope, unsafe preset data, transcript retention and logs. Keep controls least-privileged. Fix safety defects as soon as found in any phase.

## Phase 3 owner handoff

Start with the recorded AE 26.5.0 macOS arm64 environment and reconfirm the owner's exact build. The existing manifest range does not establish support across AE 2026. Include the tested OS, architecture, CEP runtime, plugin versions, build identifier, package checksum, supported loading method and rollback steps. If signing or loading remains blocked, report that explicitly. Do not change Adobe security settings.

Give the owner [the disposable smoke test](VERIFY.md) followed by tasks 02, 03, 08, 09 and 10 on synthetic footage. Test built-in mode first, then each installed provider, undo, save and reopen. Keep Premiere tasks 04–07 separate. For every case capture expected result, observed result, pass/fail, host build and any leftover changes. Return failures to the responsible phase and retest the same fixture before promoting a candidate.

## Standing brief

> Read AGENTS.md and PROGRESS.md, check git status and preserve all user work. Read [the source study](JERRYFLOW-STUDY.md) and the relevant section of [the plan](MOTIONKIT-PLAN.md). Verify claims against the current files and exact host version. Use the existing registry, validation, saved settings, CEP dispatcher, UXP actions and scoped local companion where appropriate. Keep all old presets working. Implement only the selected task. Make original assets and treatments. Do not copy, run or modify JerryFlow. Keep Phase 1 preview-only. Never allow a disconnected native panel to simulate success.
>
> No production media, live project edits, security changes, remote relays, publishing or pushes. Use only explicitly authorized disposable host tests. If unavailable, finish independent local work, leave unproved writes disabled and report the missing evidence. Preserve undo boundaries, current selection and user edits. Validate every host request again at execution. Do not replay uncertain writes. Show precise unsupported reasons.
>
> Before editing, identify affected callers, host adapters, presets, tests and fixtures. Add a focused regression test, run the applicable checks below and review the diff. Update the progress record and affected command matrix entries with evidence. Report changed files, measured behavior, unresolved failures and the next smallest task. Separate browser, simulated host, companion, real AE and real Premiere results.

> For each task, trace one real interaction from visible label through saved settings, request validation, target resolution and native mutation to readback and undo. Use [REA findings](JERRYFLOW-STUDY.md#rea-evidence-and-limits) for reference behavior. Treat the fixtures below as MotionKit design requirements. Report which observations came from source, which were confirmed in the host and which remain hypotheses. Avoid expanding the product merely to reproduce reference quirks.

## Reference tasks and acceptance fixtures

Apply only the portion belonging to the current phase. All instructions below to run Adobe, inspect a native render, install a package or perform host undo are manual checks for the owner in Phase 3. Local simulated tests remain the implementing agent's responsibility.

### 01 | Prove the existing host paths

> Add a stale-target fixture with two sequences sharing the same name and frame rate. Inspect A, switch to B in the same project, then submit A's marker request. Verify neither sequence changes. A project GUID check alone is insufficient. Repeat with a changed playhead and an occupied tick. Record exact rejection and refresh behavior.

> Reconcile COMPATIBILITY.md, KNOWN_ISSUES.md, docs/AUDIT.md, docs/COMMANDS.md and the newer Phase 2B notes against source. Check actual host versions and available approved loading paths without changing them. Follow [the disposable checklist](VERIFY.md) only where authorized. First inspect context, then test rotation and an isolated marker with readback and undo. Switch the active sequence inside the same project between inspection and Apply. Reject the stale request. Record exact identity, time, labels, undo count and any leftover items. Verify that local media jobs and Adobe writes are reported separately.

**Exit evidence.** Each host has either a reproducible successful run or a named blocker. A browser screenshot cannot satisfy this gate.

### 02 | Make AE fast for everyday work

> Use a 25 fps comp with A visible on frames [24,72) and B on [60,96). Slip A by seven source frames. Group trim must produce [24,96) with child spans [0,48) and [36,72). Individual trim must produce wrappers of 48 and 36 frames at 24 and 60. Compare the same source frame at each visible boundary, including the slip. Change click order without changing stack order. Names and output must remain stable. Inject failure after the first offset change in a simulated adapter. Verify precise recovery instructions and no automatic second attempt.

> Audit the existing 17 quick tools and shortcut handling before adding any command. Keep motion.precompose backward compatible. Add grouped trim and individual placement from the plan, plus pinned selection-length adjustment and text actions where missing. Trace src/core.ts through capabilities, preset migration, bridge, packaged schema and hosts/cep/motion.jsxinc. Handle invalid selection before opening an undo group. Verify order, offsets, source slip, child keys and unchanged outside layers. Surface precise refusal reasons in the command palette.

**Exit evidence.** Legacy preset fixture, two overlapping layers, nonzero start, reversed selection order, duplicate names, locked layer, unselected dependent and matte. Verify native undo restores the complete stack.

### 03 | Deliver one complete editable treatment

> Use an installed effect, a local FFX and a saved MotionKit treatment all named Punch. Pin each, reopen, remove one favorite and confirm the other two still resolve. Store kind, host and stable provider or asset identity separately from display text. Simulate a provider disappearing between preview and Apply. Refresh the proposed stack and require a new Apply. For two selected targets, count one intended application per target and restore the original selection. Do not loop a selection-wide preset call.
>
> At 60 fps with the playhead at frame 120, expect the hit only on [120,121). A four-frame Burst occupies [120,124). Test with an unrelated layer underneath. If an adjustment would change that layer, show the stack scope before committing or refuse single-layer mode. The inspector must list the created layer, effective frame range and native effect names.

> Build one built-in one-frame pixel hit first. Use original settings, selected placement and explicit stack scope. Add preview, preflight, saved preset, host write, readback and a repeat action. Verify frame boundaries, manual parameter edits, save and reopen with the panel closed. Then add a read-only effect inventory per host. Add one optional BCC provider only after obtaining a real parameter map. Exercise built-in only, prefer installed and require chosen. A missing or changed provider must never leave a partially applied stack presented as successful.

**Exit evidence.** Render before, target and next frame on static test footage at 24000/1001, 24, 25, 30000/1001, 30, 50, 60000/1001 and 60 fps. Only the target may differ. Test end-of-comp refusal and a machine profile with no third-party effects.

### 04 | Review podcast silence without modifying timelines

> Use a 25 fps fixture where mic A is silent from 10 to 14 seconds and mic B speaks from 11 to 13. Only the two outer one-second gaps are eligible before handles. Repeat with mic B missing, an uncertain word at 10.5 and a protected laugh at 13.5. Verify no cut crosses protected audio. A failed decoder, missing alignment or empty result must leave the existing review and every host marker untouched.

> Extend companion/Engine.swift, Media.swift, Tools.swift and the existing client contracts only as needed for a local dialogue analysis job. Use scoped source IDs, validated channel roles, fixed tool arguments, cancellable streaming and bounded summaries. Keep visual Analyse behavior unchanged. Start with silence candidates and review only. Introduce speech and word protection before enabling any batch acceptance. Build a source-time review list, audition controls, per-cut overrides, savings and export. Share the decisions with hosts/uxp/panel.ts without sending raw audio through the panel.

**Exit evidence.** Synthetic room tone, digital silence, quiet last syllable, laugh, overlapping speakers, anti-phase stereo, active second mic, background music, missing channel, leading/trailing silence and an event crossing a processing boundary. Measure misses and false removals against human labels. Any protected speech lost blocks batch acceptance.

### 05 | Prove Premiere range assembly

> For the 25 fps fixture, expect retained frame ranges [0,250), [300,750) and [825,1500) to start at destination frames 0, 250 and 700. Output ends at 1375 exclusive. Check the last retained frame before each join and first after it. Layer or track order cannot substitute for time alignment. Recompute from the original map after rejecting a cut, never from previously rounded caption times.

> Start with a single constant-rate linked video/audio source. Build the reviewed source-to-output interval map and CSV export before touching native actions. Test the 60-to-55-second example from the plan. Inspect the supported UXP APIs of the installed build. In an authorized scratch project, assemble two separated retained ranges into a new sequence and read back every source and destination boundary. Verify audio channel routing and original project-item in/out points. Stop at review and export if the host cannot preserve these invariants. Only extend to many ranges after proving cancellation and recovery.

**Exit evidence.** Compare start, middle and last sync slates. Match exact sequence frame counts and explain any sample rounding. Test 29.97 drop-frame display with a nonzero start, changed sequence, stale media, locked tracks, partial failure and cancellation. No source edits. No automatic fallback to keyboard macros.

### 06 | Generate Roman Hindi captions

> Lock the spelling Premiere Pro on a word group at original seconds 40–41. With both example cuts accepted it must appear at 35–36. Restore only the first two-second gap and expect 37–38 with the spelling still locked. Keep source-word identity independent of cue number. Export twice and compare text and timestamps. A word inside a proposed silence invalidates that candidate before export.

> Start with timed Hindi and mixed English fixtures and an editable glossary. Preserve the original words. Support user-corrected Roman spellings, phrase breaks and locked tokens. Apply the reviewed interval map and export clean UTF-8 SRT. Next probe existing clip transcript export and local Hindi transcription separately on the installed Premiere version. Compare an optional local multilingual engine only if needed. Never assume cue timestamps are word timestamps. Add Premiere import guidance and a bounded AE highlight export with editable text.

**Exit evidence.** Include both exact examples in the plan, names, numbers, Hindi written in Latin letters, punctuation, overlap, a word crossing a cut and a corrected phrase after recutting. Verify final timing by importing SRT into a disposable sequence. Report speech recognition errors separately from spelling preferences, caption overflow and sync errors.

### 07 | Detect music beats and extend Premiere commands

> Reproduce the reference failure mode safely with simulated markers. Seed an editor marker at frame 50 and a renamed prior MotionKit marker at 75. With both detector bands off, zero hits or a canceled analysis, expect zero marker actions. With hits at 50, 75, 100 and 100, preview two conflicts and one new marker. Apply twice. Only one addition is permitted across both runs. A count increase alone cannot prove correctness. Read back owner, tick and label.

> Use a selected local music stem and the shared timing model. Provide transient and tempo-grid modes with confidence, phase adjustment, subdivision and preview. Extend hosts/uxp/premiere.ts and hosts/cep/services.jsxinc with bounded marker writes, occupied-time handling, exact readback and safe removal of unchanged markers from one run. Add searchable Premiere shortcuts from the plan in priority order. Test each against its selection context. Keep unsupported operations visibly unavailable.

**Exit evidence.** Synthetic clicks at 90 and 120 BPM, offbeat accents, tempo switch, quiet intro, silence and speech-only audio. Measure precision and recall within one frame on click fixtures. Verify repeat adds zero duplicates, unrelated markers survive and user-modified markers are preserved.

### 08 | Improve graph, palette and typography tools

> Give one scalar effect slider four keys at frames 0, 10, 20 and 30 with values 0, 100, 25 and 75. Select only the middle pair. Present the same property through two fixture selection paths. Expect one planned segment with negative value change. Preserve the first selected key's incoming side and the last selected key's outgoing side, including interpolation and ease. Compare values at frames 12, 15 and 18 after one and two applications. Repeat with flat values, a protected hold and nonadjacent keys. Never run a second pass to compensate for an unexplained mismatch.

> Extend src/math.ts, motion.tsx, settings.tsx, type.tsx and existing CEP generators in small slices. First make side-specific easing and saved curve previews reliable. Then add named palettes and scoped color application. Then implement word punch and a range-selector reveal with editable text. Preserve v1 data, keep graph previews honest about approximation and require an explicit action to update previously edited layers.

**Exit evidence.** Compare increasing, decreasing and flat scalar keys, mixed-sign 2D scale, repeated application and untouched neighboring keys. Check shared solids, alpha, project color depth, font fallback, Hindi combining sequences, emoji, long lines and vertical safe margins.

### 09 | Expand the treatment library across hosts

> Split this prompt into independently verified treatments. For a cut at frame 100, name the two halves Outgoing and Incoming. An eight-frame blur affects [96,100) and [100,104). Specify visible samples before editing. Start neutral at 96, reach peak at 99 and 100, finish neutral at 103. A key at exclusive out alone cannot prove peak visibility. Inspect frames 95, 96, 99, 100, 103 and 104. Swap stack order and selection order separately. Resolve the same chronological cut or refuse unsafe compositing. Reject gaps, overlaps and insufficient duration before adding layers.
>
> For shake, save editable X/Y envelopes, seed, frequency in cycles per second, amplitude, decay, trim and placement. Use the existing seeded utility where suitable. Derive preview, transform and blur from one sampled track. For a 12-frame kick on [40,100) with playhead 65, start, playhead and end modes produce [40,52), [65,77) and [88,100). With the same seed the local samples must agree across placements and after reopening. Editing one envelope invalidates old samples. Confirm neutral final position, finite blur at rest, no uncovered edges and editable native keys. Test a second rate to catch frame-dependent frequency.

> Reuse the validated one-frame route. Add a four-frame burst, centered push, whip, zoom, handheld and recoil, then native glow. Probe Sapphire Shake, BCC and Deep Glow one version and host at a time. For each candidate record actual parameter metadata, editable controls, supported frame depths, native alternative and visual differences. Add Premiere support only after independently testing filter creation, insertion, parameter writes, keyframes, undo and reopen. Keep an editable AE source for any rendered handoff.

**Exit evidence.** Each variant has distinct output on a fixed fixture, edge coverage, deterministic seed where supported, neutral endpoints, no hidden dependency and a verified failure path. Include missing provider, old version, renamed display label, unsupported target and render watermark checks.

### 10 | Recover a simple pre-comp safely

> Reuse task 02's fixture. Store enough provenance to match the exact parent, wrapper, child order, original time offsets and source identities without trusting names. Rename an unrelated layer to match the wrapper. Confirm no name-based replacement. Change the wrapper timing by one frame and require refusal. For the unchanged case, compare the duplicate before and after expansion at frames 23, 24, 59, 60, 71, 72, 95 and 96. Confirm every other source usage remains unchanged.

> Implement only the narrow expansion described in the plan. Require provenance and unchanged source and wrapper state. Start with a read-only eligibility report. On approved fixtures only, expand into a duplicate parent, retain a disabled wrapper for recovery and preserve all original source usage. Refuse ambiguous dependency graphs. Never delete source compositions. Investigate copy and undo behavior before exposing the action.

**Exit evidence.** Compare stack, timing and rendered boundaries before grouping and after expansion. Include a source used twice, trimmed wrapper, changed transform, parent, matte, effect, time remap, nested pre-comp and missing metadata. Every unsupported fixture must produce zero changes.

## Verification and reporting

| Surface | Existing checks and required additions |
|---|---|
| Shared and packaged | Use the package scripts test and build. Extend tests/core.test.mjs and tests/native.test.mjs. Use package checks for distribution changes. Verify invalid input, old saved data, duplicate IDs and missing dependencies. |
| UI | Use test:browser and the dedicated localhost Browse tab. Check 240, 280, 360, 420 and 800 px, keyboard-only operation, focus, panel resize, reduced motion and disconnected hosts. Record any fallback. |
| Companion | Use build:companion, test:media and test:media:browser for affected paths. Run bench:media where applicable and a separate 60/120-minute interview trial. Record elapsed time, real-time factor, peak memory, scratch disk, progress, cancel latency, restart and source integrity. |
| Adobe | Follow the disposable checklist. Record exact build, OS, effect versions, project settings, inputs, expected and observed native values, rendered evidence, undo, reopen and remaining artifacts. Treat unavailable hardware or licenses as unverified. |

For the two-hour trial compare manual review, Premiere's built-in pause tool and MotionKit on the **same** permitted footage. Record editor attention time separately from machine time. Count clipped words, missed silences, bad joins, caption corrections per minute and sync at first, middle and last slate. Reject any run with an altered original, lost protected speech, cumulative drift or unverifiable partial write. Report actual measurements before setting performance promises.
