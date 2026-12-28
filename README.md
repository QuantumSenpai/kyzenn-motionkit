<p align="center">
  <img src="public/motionkit.svg" width="84" height="84" alt="">
</p>
<h1 align="center">MotionKit</h1>
<p align="center">
  A local After Effects panel for cutting to the beat, shaping motion and building impact frames.<br>
  <strong>AMV.6</strong> · After Effects 2026 · macOS · by Kyzenn
</p>
<p align="center">
  <a href="#before-you-start">Requirements</a> ·
  <a href="#install-on-macos">Install</a> ·
  <a href="#your-first-edit">First edit</a> ·
  <a href="#development">Development</a>
</p>

## Before you start

> [!IMPORTANT]
> **Install and activate all three plug-ins before using the full AMV workflow.** Open After Effects and test each effect below on a disposable layer. If any effect is missing, watermarked or fails to load, stop here and fix the installation first.

| Required plug-in | Search in Effects & Presets | Used for |
| --- | --- | --- |
| Boris FX Continuum (BCC) | `BCC+ Directional Blur`, `BCC+ Glow` | Directional smears and glow |
| Boris FX Sapphire | `S_Shake`, `S_BlurMoCurves`, `S_Glow` | Camera shake, zooms and light hits |
| Deep Glow by Plugin Everything | `Deep Glow` | Bloom on text and impact frames |

These are separately licensed products. MotionKit does not bundle them. Native tools such as the graph editor work independently, so opening the panel alone does not confirm plug-in compatibility.

**Host** · After Effects 26.5–26.9 with CEP 12. The owner build was tested on macOS with AE 26.5. Use an approved CEP development setup. This build is unsigned. If your setup requires signing, stop and use a signed build. Leave Adobe security settings unchanged.

## Install on macOS

### 1. Get the panel

**From source** — Install Node.js 26 and npm 11, then run the following in Terminal.

```sh
git clone https://github.com/QuantumSenpai/kyzenn-motionkit.git
cd kyzenn-motionkit
npm ci
npm run build
```

Copy the **`dist/cep-owner`** folder and rename the copy **`com.kyzenn.motionkit`**. The owner build can write to the active composition.

**Already have the owner ZIP?** Extract `MotionKit-AE-Owner-0.3.0-amv.6.zip` and use the included `com.kyzenn.motionkit` folder. Skip the build steps. GitHub’s **Download ZIP** contains source code and still needs the build.

### 2. Put it in the CEP extensions folder

1. Quit After Effects. In Finder press **⌘⇧G** and paste `~/Library/Application Support/Adobe/CEP/extensions/`.
2. If MotionKit is already installed, move its entire folder outside `extensions` as a backup.
3. Place the new folder here. Check that the manifest is exactly one extension folder deep.

```text
extensions/
└── com.kyzenn.motionkit/
    ├── CSXS/
    │   └── manifest.xml
    ├── host.jsx
    ├── index.html
    └── panel.js
```

### 3. Open MotionKit

Start After Effects and choose **Window → Extensions → MotionKit**. Open a disposable composition and click **Refresh**. If the menu entry is missing, check the folder depth and AE version first. To roll back, quit AE and swap the new folder for your backup.

## Your first edit

1. **Find the beat.** Select one unlocked audio layer or audio precomp and generate markers. Use WAV for precise timing. Raw AAC tested about 20 ms late. Larger files or unsupported local decodes may need the local companion.
2. **Shape the clip.** Select an unlocked 2D video layer with at least six frames. In **Browse → Motion**, choose **Velocity + Zoom**. Keep music on a separate layer because the ramp also retimes clip audio.
3. **Tune the easing.** Select keyframes in AE, open **Graph**, drag the blue handles and click **Apply Curve**. Pin the graph to keep it visible while browsing.
4. **Accent a cut.** Select two clips touching at an edit and try **Cut Pulse**. Preview the cut and check Undo before continuing.

<details>
<summary><strong>View 25 AE-rendered grade and impact previews</strong></summary>

![A five-by-five sheet of MotionKit grade and impact stills rendered in After Effects](public/amv6.webp)

These stills show default settings. Other preset previews are simulated.
</details>

## Development

From a checkout with dependencies installed, run `npm run dev` and open [the browser demo](http://127.0.0.1:5173/). The demo cannot edit an Adobe project.

| Command | Purpose |
| --- | --- |
| `npm test` | Run the Node logic tests |
| `npm run build` | Type-check and build the preview, CEP, CEP owner and UXP packages |
| `npm run test:browser` | Test the UI with Chrome, the dev server running and packages built |
| `npm run bench` | Measure packaged navigation and local preview playback |

<details>
<summary><strong>Shortcuts and preview tools</strong></summary>

- Use **⌘K** for commands. Arrow keys select, Enter opens and Escape closes. Assign Option + digit shortcuts in the palette. Edit saved action groups under Library → Workspace.
- Drag the blue Bézier handles, or focus one and use arrows. Scrub numeric labels horizontally. Shift increases the step. Option refines fractional controls. Double-click the label or press Home in the field to reset.
- In Library → Reels, add photos or video thumbnails. Click tiles to toggle batch selection, use one selection to reorder, and open Smart planner to map time. The sample event replaces the working thumbnail list. Play is opt-in. Safe margins and aspect ratio are shared across preview tools.
- Open Library → Design for cursors and interface motion. Use Text for cue timing. A foreground PNG with transparency is required for Text Behind Subject.
- Use Workflow to arrange actions and preview a composition. For a new composite, add a reel first and overlay shapes, text and cursors. Use Library to save or transfer validated v1 JSON. Back up local presets with Export before clearing browser data. Demo files and thumbnails are session-only.

</details>

## Project notes

[Command coverage](docs/COMMANDS.md) · [Verification guide](docs/VERIFY.md#phase-2-direct-editing-acceptance) · [Progress](PROGRESS.md) · [Architecture](ARCHITECTURE.md) · [Compatibility](COMPATIBILITY.md) · [Known issues](KNOWN_ISSUES.md)

[280 px Main, fixture connection](docs/qa/r1-main-connected-280.png) · [360 px curve](docs/qa/curve-360.png) · [420 px multilingual text](docs/qa/type-420.png) · [800 px reel](docs/qa/reel-800.png)

The eight [sample photographs](photos.txt) are locally cached low-resolution Unsplash images under the [Unsplash License](https://unsplash.com/license). The event project and diagnostics are synthetic. No external assets are requested at runtime.
