# KYZENN MotionKit

Less repetition. More creation.

MotionKit by Kyzenn is a local editing panel for photography-heavy reels, motion graphics and kinetic text. **The browser is a demo. Adobe packages contain unverified native writes.** Use disposable test projects only. See [command coverage](docs/COMMANDS.md).

## Run

Use Node 26 and npm 11. From this repository run `npm ci` on a fresh checkout, then `npm run dev`. Open [the local preview](http://127.0.0.1:5173/). The development server binds only to loopback. The packaged CEP page opened outside Adobe reports Host unavailable.

- `npm run build` type-checks and generates `dist/preview`, `dist/cep`, `dist/cep-owner` and `dist/uxp`. Only the owner candidate accepts direct studio, structure and beat writes. See the [Phase 2 owner checks](docs/VERIFY.md#phase-2-direct-editing-acceptance).
- `npm test` runs pure TypeScript logic tests via Node.
- With Google Chrome installed, the local server running and packages built, run `npm run test:browser`. Run `npm run bench` for packaged CEP navigation and localhost preview playback in headless Chrome.

The local AE R1 candidate and installation steps are in the [owner smoke sheet](docs/VERIFY.md#r1-candidate-installation-and-first-edit).

## Edit

- Use **⌘K** for commands. Arrow keys select, Enter opens and Escape closes. Assign Option + digit shortcuts in the palette. Edit saved action groups under Library → Workspace.
- Drag the blue Bézier handles, or focus one and use arrows. Scrub numeric labels horizontally. Shift increases the step. Option refines fractional controls. Double-click the label or press Home in the field to reset.
- In Library → Reels, add photos or video thumbnails. Click tiles to toggle batch selection, use one selection to reorder, and open Smart planner to map time. The sample event replaces the working thumbnail list. Play is opt-in. Safe margins and aspect ratio are shared across preview tools.
- Open Library → Design for cursors and interface motion. Use Text for cue timing. A foreground PNG with transparency is required for Text Behind Subject.
- Use Workflow to arrange actions and preview a composition. For a new composite, add a reel first and overlay shapes, text and cursors. Use Library to save or transfer validated v1 JSON. Back up local presets with Export before clearing browser data. Demo files and thumbnails are session-only.

## Evidence and boundaries

[Progress](PROGRESS.md) · [Architecture](ARCHITECTURE.md) · [Compatibility](COMPATIBILITY.md) · [Known issues](KNOWN_ISSUES.md)

[280 px Main, fixture connection](docs/qa/r1-main-connected-280.png) · [360 px curve](docs/qa/curve-360.png) · [420 px multilingual text](docs/qa/type-420.png) · [800 px reel](docs/qa/reel-800.png)

The eight [sample photographs](photos.txt) are locally cached low-resolution Unsplash images under the [Unsplash License](https://unsplash.com/license). The event project and diagnostics are synthetic. No external assets are requested at runtime.
