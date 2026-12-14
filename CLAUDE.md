# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Mud Wire is a browser-only PWA (Vite + React 19 + TypeScript + three.js/R3F + zustand + Tailwind v4) used by fablab members to design clay vases and export G-code for a WASP 40100 LDM clay printer. It is deployed to GitHub Pages (https://carlmcateer.github.io/mud-wire/) by `.github/workflows/deploy.yml` on every push to `main`. That workflow runs the tests and then builds with `BASE_PATH=/<repo>/`.

## Commands

```sh
npm run dev                          # Vite on http://localhost:5173
npm test                             # vitest run (all tests)
npx vitest run src/core/core.test.ts # one file
npx vitest run -t "shelf"            # tests whose name matches
npm run typecheck                    # tsc -p .
npm run build                        # tsc + vite build + docs → dist/ (docs in dist/docs/)
npm run docs:dev                     # docs site alone (VitePress)
```

There is no linter. Before committing, run typecheck, the tests and the build.

## Architecture

The data flows in one direction:

**Project → Surface → Toolpath → (G-code | views | report)**

- **`Project`** (`src/core/types.ts`) has two parts:
  - `design` holds the form source (`revolve` | `section` | `mesh`), the NURBS control points, the texture, `shrinkage`, and the imported `section` or `mesh` data.
  - `print` holds the nozzle, layer height, feed, flow, the extrusion constant k and the base settings.
- **`makeSurface(project)`** (`src/core/surface.ts`) turns any of the three form sources into one interface:
  - `radius(theta, z)` gives the textured wall radius; `plain(theta, z)` gives the untextured one; `silhouette(zd)` gives the outline at design height.
  - Design dimensions are the *fired* size. The surface works in *printed* mm, scaled by `scale = 1/(1 − shrinkage)`.
  - Mesh radii also get `mesh.scaleR`. The mesh grid is cached, keyed by radii, height and scaleR.
- **`generateToolpath(project)`** (`src/core/toolpath.ts`) produces flat typed arrays (`pos`, `e`, `feed`, `kind`, `time`), plus `stats` and `warnings`.
  - `kind` is a `MoveKind`: Travel, Base or Wall.
  - The base is generated first: tweened concentric rings, optionally alternating with line-fill layers, in *oversized* or *fitted* mode, joined by bridges or by lifts.
  - Then comes a single continuous spiral wall.
  - Printer-limit warnings live here too, such as `Printer.shelfHeight`.
- **`useToolpath`** (`src/ui/useToolpath.ts`) runs `generateToolpath` in `src/workers/toolpath.worker.ts`. Arrays come back as transferables, and only the newest request is applied. Everything downstream consumes the returned `Toolpath`:
  - `generateGcode` (`src/core/gcode.ts`);
  - `ToolpathView`;
  - `PreviewView`, whose bead mesh comes from `src/core/bead.ts` and is built lazily on the main thread;
  - `Showcase`;
  - `src/io/summary.ts`;
  - `src/io/report.ts`, the PDF via lazy-loaded jsPDF, rendered offscreen with three.js.

### Calibration kit

- `calibrate.html` (a second Vite entry, `src/calibrate/`) is the calibration kit: flow/feed towers, a line matrix and a weighed distance test, for nozzles that aren't `tested` yet.
- The generators live in `src/core/calibration.ts` and return ordinary `Toolpath`s (via `Builder` / `packToolpath` from `toolpath.ts`). `Toolpath.labels` become G-code comments.
- Results are logged in their own store (`mud-wire-calibration-v1`). `suggestPreset` turns them into a `NOZZLE_PRESETS` row; `presetCode` gives the row to paste into `src/core/defaults.ts`. A row with `extrusionK` gives that nozzle its own k.

### Non-planar loft (experimental, `non-planar` branch)

- `design.source === 'loft'` with `design.loft` (`LoftData`): closed section curves stacked up the vase. Each section has control points `{x, y, dz}` (closed periodic B-splines), a `shape` they came from, and `tilt` / `wave` Z tools. `src/core/loft.ts` holds the geometry; the bottom section is forced flat by `sanitizeLoft`.
- `buildLoftField` lofts the sections into two grids over (angle, t): radius and height. The loft passes through every section (global B-spline interpolation), with degree `continuity + 1` (G1/G2/G3).
- `makeSurface` still gives `radius(θ, z)` for loft designs (by inverting t), so the base, views and exports work. It also sets `surface.loft` and `surface.loftRadius`. `surface.topAt(θ)` is the rim height (uneven on a loft; views and STL follow it).
- `generateToolpath` walks a loft wall in (θ, t), not (θ, z): E per mm × (gap down to the lap below / layer height). So the flow heatmap shows layer thickness.
- **Preview site.** Pushing the `non-planar` branch re-runs main's deploy, which builds this branch into `/preview/` (see `.github/workflows/preview.yml` on the branch and the preview steps in main's `deploy.yml`). The preview build (`__PREVIEW__`) saves under its own localStorage key.

### State

`src/state/store.ts` is a zustand store persisted to localStorage under key **`mud-wire-v1`** (migrated from `mud-path-v1`).
- Anything loaded goes through `normalizeProject` / `sanitizePrint` in `src/core/defaults.ts`: from storage, or from `.mudwire` / `.mudpath` / `.json` session files.
- Those functions clamp every field and migrate old values, for example k 0.05 → 0.0175.
- **When you add a field to `Project`, add its default and its clamping there.**

### Coordinates

- Bed/print space is millimetres, with the bed centred and Z up.
- three.js scenes map print (x, y, z) to (x, z, −y).
- The Profile and 3D views show the fired size, with a faint ghost of the printed size.

### Help cards and docs

- **Help topics.** `src/help/topics.ts` (`HELP`) holds the text of every hover card. `HelpTip`, `helpHover` and `HelpInfo` live in `src/ui/HelpCard.tsx`; the shared controls take a `help` prop.
- **Docs anchors.** Each topic's `docs` names a `page#anchor`; the anchor must be an explicit `{#anchor}` heading in `docs/<page>.md`. `src/help/help.test.ts` checks this, and that every clip file exists.
- **Clips.** `public/help/clips/<id>.mp4` + `.jpg`, rendered by the dev-only page `clips.html` (`src/dev/clipsPage.tsx`, specs in `src/help/clipSpecs.ts`, renderer `src/help/clipRender.ts`). A dev-server plugin in `vite.config.ts` saves them. Re-render a clip when a change alters what it shows: `/clips.html?only=<id>&auto=1`.
- **Docs site.** VitePress, in `docs/` (public, like the rest of the repo). `npm run build` builds it into `dist/docs` *after* `vite build`, which empties `dist`. The app's service worker skips `/docs` (`navigateFallbackDenylist`), so don't remove that.

## Domain rules (don't break these)

- **G-code dialect.** WASP: `G21`/`G90`/`M83` (relative E), one `G1 F X Y Z E` per line. E per mm = `k × layer × nozzle × flow`. k = 0.0175 is calibrated from a real 8 mm / 3.5 mm-layer print, so don't change it casually.
- **Export file names.** The WASP 40100 rejects file names containing brackets or spaces, so exports use `name_YYYYMMDD_HHMMSS.gcode` (`gcodeFileName`).
- **Nozzle presets.** `NOZZLE_PRESETS` in `src/core/defaults.ts` is the single table for them. Only 8 mm is marked `tested`.
- **Version.** `APP_VERSION` in `src/core/gcode.ts` and `package.json` `version` must be bumped together, with a new entry at the top of `docs/changelog.md` (user-facing wording, `{#v0-x-y}` anchor).
- **About date.** The About card's date is `__BUILD_DATE__`, injected by `vite.config.ts`.

## Tests

The tests are `src/core/*.test.ts`. Their local `defaultProject()` wrapper pins *legacy* settings (shrinkage 0, nozzle 4, concentric base…) so geometry expectations stay stable. It is not the first-run defaults. Use `baseDefaultProject` when a test is about the real defaults.

## Repo conventions

- **Private folders.** `reference/` and `printer-tests/` are private (gitignored). Never commit them, quote them, or name their files in public code or docs.
- **Commit identity.** Commits use the repo-local personal identity (`Carl McAteer`, a GitHub noreply email), not the work account.
- **Browser testing.** Use `http://127.0.0.1:5173`, which has separate localStorage, so the user's saved design on `localhost:5173` isn't overwritten.
