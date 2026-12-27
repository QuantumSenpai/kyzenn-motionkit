# MotionKit | Product and engineering plan

**Planning only.** Read the [evidence report](JERRYFLOW-STUDY.md) for the baseline and the [implementation prompts](IMPLEMENTATION-PROMPTS.md) for sequencing. Everything below is proposed unless linked to an existing feature or API. Numerical defaults are starting points for testing.

## Two editing sessions to optimize

**Vertical edit in AE.** Select two shots, choose a pinned eight-frame push, preview the cut and apply. Select a word, add a one-frame accent at the playhead, then adjust its glow in Effect Controls. Close MotionKit. Open the project again and adjust everything from AE. Measure selection-to-apply time and corrections against making the same treatment by hand.

**Interview in Premiere.** Choose the dialogue sources, analyze once, listen around questionable joins and accept a shorter sequence. Review Roman Hindi captions on that edit. Export SRT, then send only selected highlight ranges to AE for animated type. A two-hour job must stay usable without loading two hours of waveform samples into the panel.

Keep the existing Home, Motion, Typography, Library and Media surfaces. Give the Premiere panel a compact command list and a review view. Put favorites, target, duration, effect source and the primary action in the first view. Show details on demand. Let users repeat the last treatment with a fresh selection check. Preserve values per workspace. Respect reduced motion and disable flashing previews by default. No autoplay audio.

## After Effects workbench

### Fast commands

| Group | Choices and behavior |
|---|---|
| Layers | Adjustment, solid, text, null, camera, center anchor with position compensation, fit, fill, flip, quarter turn, stagger, align in/out to playhead, trim to work area, duplicate with offset, reverse order, freeze and blur. Reuse existing commands where present. A camera needs a separate 3D capability check. |
| Placement | Start, end, playhead or selected marker. Show target names, time span and whether each selected layer or the entire selection will be affected. Refuse out-of-bounds timing. |
| Favorites | Search by aliases such as “nest”, “unpack”, “punch”, “shake” and “subtitles”. Pin variants with their settings. Keep Cmd/Ctrl+K and existing assignable slots panel-local. Ignore shortcuts in editable fields, during input composition or when a modal owns focus. Detect duplicates and provide reset. |
| Presets | Distinguish MotionKit settings, installed effects and user-chosen local FFX. Show required dependencies, category, recent use and preview provenance. No automatic downloads or execution of imported strings. Test presets on disposable layers and explain that arbitrary FFX contents cannot be guaranteed editable or portable. |

### Pre-compose and expand

1. Preserve the existing group behavior for previous presets. Add **group trimmed to selection** and **one per layer**. Show proposed names, collision suffixes, duration, insertion point and warnings before the first write.
2. For trimmed groups, require contiguous, independent, forward 2D layers. Check dependencies in both directions, including unselected children, matte users and references. Reject unknown dependencies, expressions, remapping, stretch, 3D, locks, adjustment interactions and blend modes that depend on surrounding layers. Revalidate immediately before mutation.
3. Use the earliest in and latest exclusive out. Move the inner timing by the negative of the earliest in and place the wrapper at that original time. Preserve source slip and animated keys. Work from bottom to top for independent groups and reacquire layer identities as indices change. For layers spanning frames 24–72 and 60–96 the wrapper spans 24–96, with inner spans 0–48 and 36–72. Check nonzero display start separately.
4. **Expand** starts with one unchanged MotionKit-created wrapper. Require matching size, pixel aspect, rate, origin and duration, identity transform, full opacity, normal compositing, no wrapper effects, masks, time changes or external references. Require a trustworthy record of the original stack and current child identities. First allow plain 2D footage only, with no effects, audio or dependent properties. Refuse changed or ambiguous cases with the specific reason.
5. Rehearse in a duplicate parent. Restore stack order and offsets, compare rendered boundary frames, then disable the wrapper in the duplicate only. Temporarily isolate alternatives for comparison so the image is never doubled. Keep the source comp and other usages untouched. Do not offer general flattening. Stop on failed readback, report any remaining duplicate and never retry automatically.

The community scripting guide documents [precompose](https://ae-scripting.docsforadobe.dev/layer/layercollection/#layercollectionprecompose) and [copyToComp](https://ae-scripting.docsforadobe.dev/layer/layer/#layercopytocomp), including insertion order and historical undo warnings. These primitives need real undo, save and reopen tests. No general inverse is assumed.

### Graphs, color and text

**Graphs.** Keep the existing eight cubics and three procedural choices. Add searchable families with distinct previews. Start with slow drift, fast attack, soft landing, back-in, back-out, double hit, damped settle and stepped hold. Overlay the value curve and optionally show speed in units per second. Make time and value axes explicit. A spatial path is separate from temporal speed. Provide mirror in time with endpoints exchanged and normalized, reverse motion as a separate action, copy/paste, save, favorite, reset and incoming-only, outgoing-only or both. Display the affected segments before applying.

Use analytical temporal easing where representable. Preserve unselected neighbors and the untouched side of boundary keys. Validate signed deltas, zero delta, hold interpolation, separated dimensions and extreme handles. Keep protected properties disabled. Show when a sampled approximation adds keys, estimate total keys and reject excess before mutation. Compare actual intermediate values and velocities with the preview. [KeyframeEase](https://ae-scripting.docsforadobe.dev/other/keyframeease/) documents the influence bounds.

**Palettes.** Extend brand preferences with named swatches for background, text, accent, secondary and glow. Starter palettes for review are Ink (101114, F5F5F2, B5FA39), Mango (24152E, FFF2D6, FF9845) and Ice (071D2B, EAFBFF, 55D6FF). Show hex, RGB, contrast on chosen background and undoable swaps. Apply explicitly to supported selected fills, strokes, text, solids or color controls. Never recolor identical values elsewhere by accident. Duplicating a shared solid before recoloring avoids changing other uses. Keep labels and theme separate. State the assumed sRGB input and test working-space conversion, alpha and 8/16/32-bpc projects before claiming color fidelity.

**Type.** Keep the existing 16 recipes. Prioritize editable word punch, tracking reveal, masked slide, blur settle, bounce, typewriter and karaoke highlight. Prefer a single text layer with native animators, range selectors and keys where feasible. Offer in, hold, out, stagger, baseline, scale, tracking, line width, alignment, colors, font and safe margins. Preserve grapheme clusters and punctuation. After text changes, recheck word ranges and offer explicit retiming. Flag missing glyphs. Keep accessible plain captions separate from decorative animations.

### Effects, transitions and shakes

Offer three choices for each host. **Built-in only** is the portable default and must never add third-party components. **Prefer installed** lets the user rank providers and shows the resolved stack and any visual differences before Apply. **Require chosen** blocks if any required part is missing. Save intent and resolved provider/version with the preset. Opening a preset never silently changes an existing composition. Exporting a native variant creates a separate preset.

| Intent | Built-in AE starting point | Optional candidate | User controls |
|---|---|---|---|
| One-frame pixel hit | Mosaic, channel or hue shift, exposure | [BCC+ Video Glitch](https://borisfx.com/documentation/continuum/bcc-plus-video-glitch/) | Block size, distortion, mix, seed where supported |
| Negative punch | Invert and Offset | Sapphire distortion if verified | Amount, displacement, axis |
| Light hit or title bloom | Glow and Exposure | [Deep Glow](https://www.plugineverything.com/deep-glow) or Sapphire glow | Radius, threshold, intensity, color, mix |
| Handheld, kick, recoil | Transform, edge extension and directional blur | [Sapphire Shake](https://borisfx.com/documentation/sapphire/ae/shake/) | X/Y, rotation, frequency, decay, seed, edge treatment |
| Push, whip, crash zoom | Transform, Motion Tile and blur | Compatible Boris or Sapphire variant after probing | Direction, distance, pivot, overscan, ease, frames |
| Defocus, ripple, lens hit | Gaussian Blur, Turbulent Displace or Optics Compensation | Tested vendor blur or warp | Peak, center, falloff, duration |

These are creative equivalents. Match their perceived strength using reference frames in each host. Never transfer raw parameter numbers across providers. Deep Glow support in Premiere is unconfirmed. Do not advertise it there without an installed, working component and a successful test render. Keep versions separate.

**Discovery.** In AE enumerate [app.effects](https://ae-scripting.docsforadobe.dev/general/application/#appeffects) and check the target's [PropertyGroup](https://ae-scripting.docsforadobe.dev/property/propertygroup/) before adding anything. In Premiere probe [VideoFilterFactory](https://developer.adobe.com/premiere/uxp/ppro-reference/classes/videofilterfactory) independently. Store observed match name, version if exposed, parameter identity, type, units, legal range, default, animation support, color depth and host build. Reacquire references after indexed group changes. A name match cannot prove a license, watermark-free rendering or compatible controls. Discovery is read-only. Any add, render or removal test belongs in an approved disposable project.

**Editing rules**

- One Frame occupies exactly one native frame from its snapped anchor up to the next frame. Burst offers 2, 4 or 6 frames. Check adjacent rendered frames for leakage, time sampling or motion blur. Use a bounded adjustment or isolated layer as appropriate. An adjustment affects the stack beneath it. Show that scope and refuse ambiguous single-layer requests.
- A centered eight-frame transition spans four frames before the cut and four after. Give an extra odd frame to the incoming side. For adjacent clips use independent outgoing and incoming animation. Require actual media handles for overlaps. Never fake missing frames or change cut length silently.
- Offer impact, handheld, wave, recoil and bounce. Seed previews and output identically. Scale offsets relative to frame size, show edge exposure, return to neutral and respect the key budget. Start with native keys. Use named slider, point, angle and color controls only when they drive a real parameter. Any expressions must be reviewed, bundled locally and independent of the panel.
- For AE, leave named effects, animators and keyframes editable after closing the panel. Never overwrite manual edits on refresh. Offer an explicit new variant on conflict. For Premiere, start with native Motion, Opacity and individually verified filters. Disable unsupported variants with a reason. A rendered handoff from AE is a labeled alternative with its editable AE source retained.

## Premiere shortcuts

Use one searchable list with favorites, configurable panel-focused keys and context hints. Every entry must show its target and whether it is available. Keep guidance for manual host commands separate from executable actions. Bind no global OS shortcuts.

| Priority | Commands | Prerequisite |
|---|---|---|
| First | Refresh selection, reveal sequence details, new bin, import picked files, import verified outputs, stills to new sequence, comment at playhead | Reuse existing paths and add exact readback |
| Review | Previous/next proposed cut, audition join, keep, shorten, restore, protect range, accept high-confidence set, jump to next low-confidence word, undo review choice, export decisions | Local review state works before native writes |
| Rhythm | Detect hits, detect beats, half/double tempo, nudge phase, mark every second/fourth beat, preview markers, commit reviewed markers, remove this run's unchanged markers | Verified time map and marker ownership |
| Assembly | Mark selection bounds, duplicate sequence, set review in/out, create selects, assemble approved ranges, add chapter markers, export caption file | Verify sequence identity and each action separately |
| Styling | Fit/fill, center, punch zoom, rotation, opacity fade, apply saved effect, paste timing, reset only owned keys, apply chosen transition | Verify selected track items, component identity, handles and writable parameters |
| Advanced | Ripple trim, close gaps, split at playhead, nest, unnest, multicam switching, linked audio crossfades | Research individually. Show a manual route until a supported API and safe undo are demonstrated |

## Podcast workflow

Premiere already offers [bulk pause and filler review](https://helpx.adobe.com/premiere/desktop/edit-projects/edit-video-using-text-based-editing/detect-and-delete-pauses-in-transcripts.html). Benchmark against that first. MotionKit should add conservative multi-mic decisions, reusable timing, join audition and Roman Hindi captions. Do not automate menus by localized text.

### Analyze locally

1. Start with one continuous, constant-rate interview and its linked audio, or a user-selected, time-aligned dialogue stem for review. Verify source identity, source in/out, sequence origin, timebase, sample rate, channel roles and offsets. A mixdown cannot establish how arbitrary timeline clips should be cut. Without a verified mapping, allow analysis and report export only.
2. Decode bounded windows in the existing companion. Preserve source timestamps, process dialogue channels separately and carry detector state across boundaries. A stereo sum can cancel speech. Use a low-resolution peak summary for display. Store decisions separately from media, support cancel and resume at verified boundaries, invalidate cache on media, alignment, settings or model changes. Avoid a fixed short conversion timeout. Keep transcripts local, opt in to retention and offer deletion.
3. Use [FFmpeg silence detection](https://ffmpeg.org/ffmpeg-filters.html#silencedetect) as a baseline. Calibrate per mic from room tone and known quiet speech. Starting trial for a clean recording is −42 dBFS for at least 800 ms, with separate open and close thresholds to avoid chatter. Add a speech detector and timed-word protection. Only propose automatic shortening where **all** dialogue mics are quiet, no speech is detected, no word overlaps and no user protection applies. Missing evidence downgrades a candidate to review. Exclude music beds from dialogue detection but preserve their sync.
4. Protect breaths near words, laughs, overlapping speakers, quiet endings, intentional pauses, sponsor reads and uncertain segments. Leave 180 ms after speech and 120 ms before the next word. Keep at least 350 ms total pause, splitting extra time between the sides. Round removal start up and end down to frame boundaries. Skip savings under 250 ms. Provide gentle, balanced and custom profiles with visible actual values. Longer dramatic pauses require review.
5. Keep separate lists for silence, repeated words, fillers, unclear speech and caption overflow. **An unclear syllable stays in the recording.** Offer audition and corrections for unintelligible words. Fix hard-to-read captions by reflowing or extending cues within speech bounds. Only remove a spoken word after explicit editorial review.

### Review and conform

Show original duration, proposed savings, resulting duration, count and longest cut. Give every row source time, reason, active speakers if known, confidence basis, transcript context, protected handles and before/after audition with two seconds of context. Let the editor adjust the boundary, keep, protect, reject all or accept reviewed cuts. A change updates all totals and invalidates stale previews.

Keep an ordered list of disjoint half-open source intervals. Record source identity, original sequence span, retained source span, destination span, rate, channel links, decision and revision. Keep sample positions in analysis and exact sequence ticks for editing. Avoid cumulative floating-point seconds. Each retained span starts after the summed durations of earlier retained spans. Convert to milliseconds only for SRT delivery.

**Worked fixture at 25 fps.** Remove seconds 10–12 and 30–33 from 60 seconds. The output lasts 55 seconds. Original second 20 becomes 18 and second 40 becomes 35. A marker at 11 is reported as removed from the proposed copy only. A word straddling second 30 blocks the cut. Recalculate after any change. Sequence display timecode is a separate offset.

Adobe documents [sequence cloning](https://developer.adobe.com/premiere/uxp/ppro-reference/classes/sequence) and [insert, overwrite and remove actions](https://developer.adobe.com/premiere/uxp/ppro-reference/classes/sequenceeditor). Their existence does not establish a frame-accurate linked ripple operation. First prove one retained source range with its audio, then two separated ranges, in a new sequence. Avoid mutating shared project-item in/out points. Verify every clip boundary, channel mapping, sync and total duration. If a safe range operation is unavailable, deliver reviewed source/destination CSV and manual Premiere instructions. Do not claim automatic editing.

Only after that proof, allow an explicitly named new sequence. Leave the original unchanged. Reject locked or unmapped tracks, nests, multicam, speed changes, VFR, effects spanning joins and existing graphics without a preservation plan. Report partial outputs on interruption. Never retry writes blindly. Audition pops and room-tone discontinuities. Offer short audio smoothing only after testing real handles and sync.

### Music beats

Select a music stem explicitly. Separate transient detection from a periodic beat grid. Use onset strength, tempo estimation and beat tracking as in the [librosa reference](https://github.com/librosa/librosa/blob/main/librosa/beat.py). This is an algorithm reference, with no required Python dependency. Offer sensitivity, minimum spacing, BPM range, tap tempo, half/double, phase offset, subdivision and manual first downbeat. Flag tempo changes and uncertain sections. Do not infer bar one from the loudest hit.

Map through source trim and retained spans, snap once, deduplicate and preview. Music added after dialogue edits must be analyzed against the final sequence. Use [Premiere marker actions](https://developer.adobe.com/premiere/uxp/ppro-reference/classes/markers) or AE composition markers with a run identifier. Skip occupied times. Read back time, label and ownership. Rerunning the same plan adds zero duplicates. Preserve changed markers and all unrelated markers.

### Hinglish captions

1. Accept existing timed captions or a transcript first. Premiere lists [Hindi speech recognition](https://helpx.adobe.com/premiere/desktop/add-text-images/insert-captions/languages-supported-by-speech-to-text.html). Its [Transcript API](https://developer.adobe.com/premiere/uxp/ppro-reference/classes/transcript) documents clip transcription and JSON export from 25.6. Existing transcript checks and language discovery are marked 26.3. Probe methods individually on 26.0. Do not overwrite a source transcript. Confirm offline language availability, time units and word timing on a disposable clip.
2. If necessary evaluate an optional local multilingual [whisper.cpp](https://github.com/ggml-org/whisper.cpp) model on Apple Silicon. Require explicit model selection, storage and license review. Benchmark mixed Hindi and English, compare timings and keep manual corrections. For long inputs use overlapping speech-bounded chunks, reconcile overlaps by time and text, flag ambiguous repetitions and prevent hallucinated speech during silence.
3. Preserve original transcript, timestamps, speaker if known and corrected display text separately. Transcribe in the spoken language. Romanize Hindi spans with a tested dictionary plus a candidate such as [IndicXlit](https://github.com/AI4Bharat/IndicXlit). Leave English, names, brands, numbers and already Romanized words intact. Support preferred spellings, phrase overrides and locked corrections. Transliteration alone cannot reliably choose conversational spelling or recover a misheard word.
4. Acceptance examples include “जो मैं तुमको बोल रहा हूँ अभी” → **Jo main tumko bol raha hoon abhi** and “आज Premiere Pro में cut लगाओ” → **Aaj Premiere Pro mein cut lagao**. Review मैं versus में, repeated words, proper names and changes of speaker. Never substitute an English translation.
5. Remap cues through the approved edit. Split or re-time phrases at joins, preserve corrected words and flag missing timing. If only cue-level times exist, avoid word highlighting until aligned. Start with two lines, 32 characters per line for vertical work, 17 characters per second as a warning and phrase-aware breaks. Measure rendered width against chosen font and safe area. Flag impossible fits instead of dropping words.
6. Export UTF-8 SRT relative to final sequence start, with ordered nonoverlapping positive cues. Premiere supports [importing caption files](https://helpx.adobe.com/premiere/desktop/add-text-images/insert-captions/import-caption-file-from-third-party-service.html). Verify placement manually before promising direct track creation. Offer selected excerpts to AE as editable text with optional per-word emphasis. Keep original captions available for corrections.
