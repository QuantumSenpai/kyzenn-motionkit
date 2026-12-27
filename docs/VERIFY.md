# Disposable Adobe smoke test · pending

Close production projects first. Use a fresh project and synthetic media only. Never run the checklist against event footage. Record host build, command, input, expected and observed values, undo result and status in COMPATIBILITY.md.

1. Load the approved CEP panel or UDT development plugin as described in README.
2. Confirm the panel identifies After Effects or Premiere, without a demo indicator.
3. Confirm the actual app version agrees with the displayed version.
4. Refresh and check the scratch project name.
5. Open a 1920 × 1080 composition or sequence at 29.97 fps. Check reported dimensions and rate.
6. Select a 2D test layer or two online stills in Project. Check selection counts.
7. Start from rotation 0°. AE applies Rotation 45°. Premiere uses Rotate 45° on a new sequence from the selected stills.
8. Inspect the actual native rotation and the panel readback. Expect 45°.
9. Undo the MotionKit edit in Adobe.
10. Confirm rotation returns to 0°. Sequence creation is separate. Refresh.
11. At an unused tick, add a MotionKit marker in the active timeline. Inspect its comment and exact time.
12. Undo that addition and verify the marker disappeared and existing markers survived. Close without saving.

If any step fails, stop that workflow, record the failure and inspect partial changes before retrying.

## Phase 2 panel checks for the owner

Use the same disposable project for the following checks. Record the OS, exact Adobe build, panel size, source frame rate, observed values, Undo count and leftovers after reopening. Keep the Phase 1 private adapters disabled.

1. Dock AE at 280 × 360, then 240 px wide. Open Commands from Main, search for `crved` and press Enter. Verify focus leaves the dialog, the curve handles are available and resizing preserves a typed value. Type in a text field with an IME and check that command shortcuts stay inactive.
2. Select two layers spanning [24,72) and [60,96) at 25 fps. Give the first a source start seven frames before its in point. Refresh and compare the Grouped trim preview with [24,96) and the displayed source offset with −7. Verify the preview leaves the layer stack untouched. Return to Legacy before testing the existing grouping command.
3. Inspect Incoming and Outgoing curve previews, isolated effects and expansion eligibility. Confirm each explains its scope and blocks Apply. Pin a treatment, change provider mode and reopen it from Library. Compare the reported provider, availability, target layers and frame interval with the current selection.
4. In Premiere, dock at 240 × 200 and open Commands, Media and Review. Before testing the existing marker action, switch between two equally named disposable sequences after refreshing. Expect a stale request. Refresh and try an occupied tick. Expect the original marker to survive. At an unused tick, verify the exact label, position and a single marker Undo.
5. Pair the local companion using a disposable source. Review a completed Dialogue job, mark one candidate Shorten, undo, then protect it. Load aligned timed words, lock a Roman Hindi phrase, export CSV and SRT and check source and destination times at the first cue, a join and the last cue. Check opted-in recovery after closing and reopening the panel. Use a synthetic click track for Music and compare occupied marker ticks with the preview. Confirm the source hash and timeline are unchanged after review.
6. Test the comparative interview trial only with permitted, labelled footage. Record clipped words, missed gaps, bad joins, corrections per minute, editor attention time and slate sync separately for manual editing, Premiere and MotionKit. Native playback, plugin rendering and host latency require owner observations.

## AMV.2 owner check · 2026-12-27

1. Check `shasum -a 256 dist/MotionKit-AE-Owner-0.3.0-amv.2-beb99d8ab080.zip` against `beb99d8ab080362379e522a6639df6b986d9adbb23925a2c0e2e68f1116ceb48`. This unsigned local ZIP contains the CEP panel. Beat detection uses the separate local companion.
2. With AE closed, back up the installed folder outside the extensions directory. Only in an approved development setup, replace the complete `~/Library/Application Support/Adobe/CEP/extensions/com.kyzenn.motionkit` folder with the extracted one. Keep security settings unchanged. If loading requires signing, stop.
3. Cold start AE offline with no project open. Open MotionKit, Refresh and expand the connection pill. Record candidate `0.3.0-amv.2`, raw CEP and JSX strings, normalized versions and Build. A successful inspection should show **No active project**. The [diagnostic example](qa/amv2-fixture-diagnostics.png) uses simulated values. If rejected, keep the exact message and stop before editing.
4. In a disposable 24 fps composition, select a fresh 2D null. Refresh, choose Playhead Start, automatic duration and 100% strength. At frame 45 hover Smooth Zoom In, then click once. Expect editable Scale keys at 45 and 57, ending at 128% on a default null. Undo and Refresh. Right-click to customize. Check Heavy AMV Shake on footage and Elastic Character Bounce on text, with Animate Out placed after the entrance. Test Directional Whip on two adjacent shots using Center on Playhead at the cut. Overlap shots for Cinematic Dissolve.
5. Continue with the direct editing checks below. Inspect existing plugin parameters before applying. Capture rendered frames, key times, effect versions and Undo. If a write fails, inspect AE before retrying. To roll back, quit AE and restore the backup.

## R1 candidate installation and first edit · historical

**MotionKit AE R1 · CEP 0.1.1 · 720e11195415** targets the owner's AEFT 26.5.0 installation. The unsigned local archive is `dist/MotionKit-AE-R1-0.1.1.zip`. Its SHA-256 is `720e111954157b97aeb494db1e010763aad190cd5e2616c6c119c29f7f59ad7f`. Check it from the repository with `shasum -a 256 dist/MotionKit-AE-R1-0.1.1.zip`.

1. Quit AE. With your existing approved development loading method, move the previous `com.kyzenn.motionkit` directory to a backup **outside** the CEP extensions folder. Unzip the candidate and place its complete `com.kyzenn.motionkit` folder in `~/Library/Application Support/Adobe/CEP/extensions/`. The manifest must be one directory below that folder, in `CSXS/`. Keep the existing extension ID and preferences. Environments that require signing need an approved signed deployment.
2. From the repo, run `diff -qr dist/cep "$HOME/Library/Application Support/Adobe/CEP/extensions/com.kyzenn.motionkit"`. Expect no file differences. Restart AE and open **Window → Extensions → MotionKit**. Expand the connection line and check R1 / CEP 0.1.1. Refresh with no active comp, then in a new square-pixel 1920 × 1080 2D comp. Check the comp name and frame rate.
3. Create an unlocked, visible 2D solid, set Rotation to 0°, select it and Refresh. Expect one layer. Open **Main → Rotation**, set 45°, and click **Apply** once. Expand the connection line to see the readback in the action result. Verify 45° in AE's own Transform properties. Undo once in AE, verify 0°, then Refresh. Record the exact AE build and both observed values.
4. If inspection fails, expand the status line and record the short diagnostic, candidate ID and host build. A timeout on a write leaves the outcome uncertain. Inspect AE before taking another action. Refresh is read-only. To roll back, quit AE and restore the backed-up folder in place of the candidate.

## Phase 2 direct editing acceptance

Use the local `dist/cep-owner` build in an approved disposable AE environment. The historical R1 archive and the standard CEP build do not have these direct-write routes. Record the panel build, host version, frame rate, provider versions and any errors. For a read-only mapping report, select a single test layer with an existing effect, Refresh, then use Settings → Inspect effect parameters. Check BCC+ Directional Blur and Glow against their actual English labels and ranges. Keep Video Glitch, Chromatic Aberration and Deep Glow 2 on the diagnostic list until their controls and versions are confirmed. Refresh after changing the selected layers. Check the AE timeline, rendered frames and Undo for every successful edit. On an unexpected error inspect the project before retrying.

| Workflow | Check |
| --- | --- |
| K, L | Launch offline. Check for changes to the project, prompts and idle activity. Open Browse. Use Settings → Show welcome → Get Started. No helper starts automatically. |
| A, J | Select a 2D null, hover **Transitions → Smooth Zoom → Smooth Zoom In** and click once at frame 45. Expect native scale keys at 45 and 57 with unchanged CTI. Repeat at fractional rates, with trimmed footage and on multiple layers. Check all placement modes. An occupied interval must refuse the entire request. |
| B | In Effects → Sapphire, select an adjustment and try S_BlurMoCurves only with an installed licensed provider. Record the exact match name, version, parameter IDs, ranges, units, keyability, Transform and Blur mode, Wrap X/Y behavior, edge pixels and Undo. Compare Z Dist, Rotate, Shift and Shutter Duration with the local preview. Repeat for each available provider and verify Deep Glow Radius and Exposure independently. No provider fallback should claim success. |
| C | Select formatted text. Apply Animate In, move the CTI past the entrance and apply Animate Out. Check separate named animators, tracking, word order, masks, endpoint visibility, font, style and text. Beat-synced words use generated composition markers. |
| D | Select a root, its child and another root. Check Auto Null with animated positions and a shared upstream parent. Compare pixels, parent links, order and timing at several frames. Verify mixed dimensions and incompatible parents reject. Check Adjustment Layer size, range and insertion separately. |
| E | Use adjacent plain 2D footage with different start times, animated transforms and a mask. Move All, then Decompose in the same scripting session. Compare order, source offsets, audio, masks and keys. The child comp must remain. Check Leave Attributes on one layer. Try retiming or adding an effect to a wrapper and verify decomposition refuses. |
| F | Click One Framers → Glitch on one 2D visual layer. Expect one new adjustment spanning the playhead frame. Undo, then repeat on a manually trimmed one-frame adjustment. Expect only static effects on that existing layer. Check layer count, boundaries and adjacent frames. Try a two-frame target and verify refusal. |
| G | Start and pair the companion in Media, choose the local source folder, then select a trimmed music layer. Open Audio → Beat Markers. Test Detect Beats, cancellation, both scopes, work area, bass, offsets, spacing, label, prefix, repeat, navigation and clear with a manual marker in the way. Compare with the waveform. |
| H | Select stereo audio with unequal levels. Smooth Fade In must begin at the CTI and retain the difference between channels. Listen for jumps, overshoot and clipping. Verify filter and reverb parameter units and tails inside the trim. |
| I | Select adjacent numeric keys. Save and apply custom handles on increasing and decreasing segments. Compare times, values, signed speeds and opposite key sides. Sampled curves deliberately add keys. |
