# Behind the vibes

How Mud Wire is built: the languages, frameworks, architecture and programming ideas behind it, and what actually
happens inside the app when you move a slider. It's written for someone who knows roughly what code, a browser and a
3D printer are, but not much more. Jargon is explained the first time it comes up.

## The short version {#tldr}

- Mud Wire is a **static, client-side web app**: a bundle of HTML, CSS and JavaScript files that your browser downloads
  and runs. **There is no backend.** No server does any work, there is no database, and nothing you design is
  uploaded anywhere.
- It's written in **TypeScript**. The screens use **React**, the 3D views use **three.js** (through **React Three
  Fiber**), app state lives in a **Zustand** store, and the styling is **Tailwind CSS**.
- All the maths (curves, surfaces, toolpaths, G-code) is **pure TypeScript with no dependencies**, kept separate from
  the screens and covered by automated tests.
- The heavy calculation runs in a **Web Worker** (a background thread), so the page stays responsive.
- It's built by **Vite**, tested by **Vitest**, documented with **VitePress**, and published to **GitHub Pages** by
  **GitHub Actions** on every change. It's a **PWA**, so it installs and works offline.

## Tech stack {#stack}

| Layer | Technology | What it does here |
| --- | --- | --- |
| Language | **TypeScript** (strict mode) | JavaScript with static types: the compiler catches mistakes like passing a radius where an angle is expected. |
| UI framework | **React 19** | Builds the interface from components (functions that return what the screen should look like). |
| State | **Zustand** (+ its `persist` middleware) | One central store holding the design and UI settings; autosaves to the browser. |
| 3D | **three.js**, **React Three Fiber**, **drei** | WebGL rendering. React Three Fiber lets 3D scenes be written as React components; drei adds helpers like orbit controls. |
| Styling | **Tailwind CSS v4** | Utility classes (`flex`, `px-3`, `text-muted`) written straight onto elements; light and dark themes. |
| Icons | **lucide-react** | The line icons in the toolbar and sidebar. |
| PDF | **jsPDF** | Builds the printable report. |
| Zip | **fflate** | Bundles the "everything" download into one `.zip`. |
| Video | **Mediabunny** | Encodes the showcase MP4 using the browser's built-in video encoder (WebCodecs). |
| CAD import | **occt-import-js** (OpenCascade compiled to **WebAssembly**), **dxf-parser**, three.js `STLLoader`, the browser's SVG engine | Reads STEP, DXF, STL and SVG files. |
| Build | **Vite** | Dev server with instant reload; bundles and minifies for production. |
| Offline | **vite-plugin-pwa** (Workbox) | Generates the service worker and app manifest. |
| Tests | **Vitest** | Runs the core maths tests in Node. |
| Docs | **VitePress** | This documentation site, built from Markdown. |
| Hosting / CI | **GitHub Pages**, **GitHub Actions** | Test, build and publish on every push. |

## Architecture at a glance {#architecture}

The app is a **single-page application** (SPA): one HTML page whose content is drawn and redrawn by JavaScript.
Inside it, data flows strictly one way:

```
 ┌──────────────┐   makeSurface()   ┌───────────┐  generateToolpath()  ┌────────────┐
 │   Project    │ ────────────────▶ │  Surface  │ ───────────────────▶ │  Toolpath  │
 │ (the numbers)│                   │ r(θ, z)   │   (in a Web Worker)  │ typed arrays│
 └──────▲───────┘                   └─────┬─────┘                      └─────┬──────┘
        │ actions                          │                                  │
 ┌──────┴───────┐                          ▼                                  ▼
 │  React UI    │                  Profile / 3D views          G-code · Toolpath view · Preview
 │ (sidebar,    │                                              · stats · PDF report · video
 │  editors)    │◀──────────────────── re-render with the new results ─────────────────┘
 └──────────────┘
```

1. The **Project** is the single source of truth: plain data describing the design and the print settings.
2. The UI never edits geometry directly. It calls a store **action** (`movePoint`, `updatePrint`…), which produces a
   *new* Project.
3. Everything else is **derived** from the Project by pure functions: the Surface, then the Toolpath, then each output.
4. React notices the new Project and re-renders whatever depends on it.

This is the same idea as **Redux / the Elm architecture**: *state → view → action → new state*. Because geometry is
always recomputed from the numbers and never stored, it can't get out of sync with the settings.

### Source layout {#layout}

```
src/
  core/      pure maths: types, defaults, NURBS, profile, surface, textures, loft, toolpath, G-code, bead mesh, undo
  state/     the Zustand store (persistence, migration) and the undo history
  workers/   the toolpath Web Worker
  ui/        React components: top bar, sidebar, editors, 3D views, playback
  import/    STL / STEP / DXF / SVG readers
  io/        sessions, exports, PDF report, video, summary
  help/      hover-card text, help-clip specs and renderer
docs/        this site (VitePress, Markdown)
```

The key rule: **`core/` doesn't know React or the browser exist.** It takes numbers and returns numbers. That's what
lets it run in a worker, in Node for the tests, and in the main page, all unchanged.

## Programming paradigms {#paradigms}

- **Functional core, imperative shell.** The core is made of **pure functions**: same input, same output, no side
  effects. The "messy" parts (the DOM, pointer events, files, WebGL, storage) live in a thin outer shell in `ui/`,
  `io/` and `state/`. Pure code is easy to test and reason about.
- **Immutable state.** The Project is never changed in place. Each edit builds a new object and reuses the untouched
  parts (**structural sharing**). Comparing old and new is then a cheap reference check (`a === b`), which is how
  React, the memo caches and the undo history know what changed.
- **Derived data and memoisation.** Expensive results (the profile lookup table, the surface) are cached with
  React's `useMemo` and only recomputed when their inputs change.
- **Declarative UI.** Components describe *what* the screen should show for the current state. React works out the
  DOM changes, and React Three Fiber does the same for the 3D scene graph.
- **Procedural geometry.** The vase isn't stored as a mesh. It's a **function**, `radius(θ, z)`, that can be asked
  about any point. Meshes, toolpaths and drawings are all made by sampling that function.
- **Data-oriented toolpaths.** A toolpath can be hundreds of thousands of points. Instead of an array of objects, it's
  a **structure of arrays**: one flat `Float32Array` of positions, one of extrusion amounts, one of speeds, one
  `Uint8Array` of move kinds. That uses far less memory, is fast to loop over, and can be handed to WebGL or another
  thread without copying.
- **Strategy pattern / one interface.** Four form sources (revolve, section, mesh, loft) all produce the same
  `Surface` interface, so everything downstream works for all of them.
- **Validate at the boundary.** Any data from outside (localStorage, a session file) goes through `normalizeProject` /
  `sanitizePrint`. They clamp every field into range, fill in defaults and migrate old formats. Inside the app,
  data can be trusted.
- **Static typing.** `src/core/types.ts` defines every shape of data. TypeScript checks the whole program before
  every build, and a type error fails the build.

## The data model {#data-model}

A `Project` is a plain object with two halves:

```ts
interface Project {
  design: {            // what the vase looks like (fired size)
    source: 'revolve' | 'section' | 'mesh' | 'loft'
    points: ControlPoint[]        // NURBS profile: { z, r, w }
    texture: TextureSettings      // type, amplitude, attractors, image…
    twist, shrinkage, section?, mesh?, loft?, …
  }
  print: {             // how to print it
    nozzle, layerHeight, feedrate, flow, extrusionK,
    baseLayers, baseMode, pointsPerRev, startGcode, endGcode, …
  }
}
```

It is **JSON-serialisable** (only numbers, strings, arrays and plain objects), so saving it is just
`JSON.stringify`. A `.mudwire` session file is that JSON with a small header (app version, date). An imported mesh is
stored as a compact grid of radii, a `Float32Array` packed into a base64 string, so even that fits in the JSON.

## State management {#state}

`src/state/store.ts` is a **Zustand** store: one object holding the Project, the UI state (current view, tab, theme,
selection) and the **actions** that change them. Components subscribe to just the slice they need
(`useStore(s => s.view)`), so changing the theme doesn't redraw the toolpath.

- **Persistence.** Zustand's `persist` middleware writes the store to `localStorage` under `mud-wire-v1`, minus
  transient UI state. Writes are **debounced** (at most every 600 ms, and always when the tab is hidden), because a
  design with an imported mesh can be about a megabyte. On load, a `merge` step runs the saved Project through
  `normalizeProject`.
- **Migrations.** Old saves are upgraded on the way in: the storage key from the app's old name, old calibration
  constants, renamed fields.
- **Undo/redo.** `src/state/history.ts` subscribes to the store. Each time the Project changes, the previous Project
  is pushed onto an undo stack (up to 100). Thanks to immutability and structural sharing a snapshot costs almost
  nothing: it's a reference, not a copy. Changes are grouped into steps: everything between a pointer-down and
  pointer-up is one step (a whole drag), and so is a burst of changes less than 600 ms apart. The grouping logic is a
  pure function in `src/core/undo.ts` with its own tests.

## The geometry pipeline {#geometry}

### NURBS profile {#nurbs}

The outline is a **NURBS** (Non-Uniform Rational B-Spline) curve, the industry-standard CAD curve. `src/core/nurbs.ts`
is a small, self-contained implementation:

- a **clamped uniform knot vector**, so the curve starts and ends exactly on the first and last points;
- **de Boor's algorithm** to evaluate points on it;
- per-point **weights** (the "rational" part), which pull the curve harder or softer towards each point.

`src/core/profile.ts` samples the curve into a **lookup table** (LUT) of radius against height (~800 samples). Asking
"what's the radius at height z?" then takes a quick binary search and interpolation, instead of evaluating the
spline. The same pass checks for overhangs and for a profile that folds back on itself.

### The Surface {#surface}

`makeSurface(project)` in `src/core/surface.ts` returns an object of functions, a **closure** over the precomputed
data:

```ts
surface.radius(theta, z)   // textured wall radius at this angle and printed height
surface.plain(theta, z)    // the same without texture
surface.silhouette(zd)     // outline at a design height (for the Profile view)
surface.topAt(theta)       // rim height (uneven on a non-planar loft)
```

Inside, `radius` combines four layers:

1. **The base form.**
   - Revolve: the profile LUT, the same at every angle.
   - Imported section: a closed plan shape scaled by the profile.
   - Mesh: a bilinear lookup in a θ × z grid of radii.
   - Loft: an interpolated (angle, t) field.
2. **Twist**: the angle is offset by an eased function of height.
3. **Texture**: `textureOffset` adds a radial push in mm, from a formula per texture type, scaled by attractors and
   the Z gradient.
4. **Shrinkage**: everything is scaled by `1 / (1 − shrinkage)`, then clamped to a minimum wall radius.

**Imported meshes** (STL/STEP) are turned into that grid once, at import. The mesh is sliced at evenly spaced heights,
and at each height, rays are cast from the vertical axis at 360 angles. The outermost hit is stored. The grid is cached
by reference, so later surface builds reuse it.

**The non-planar loft** (experimental) stacks closed B-spline sections and joins them with **global B-spline
interpolation** (Piegl & Tiller's algorithm A9.1), so the surface passes exactly through every section.

## The toolpath engine {#toolpath}

`generateToolpath(project)` in `src/core/toolpath.ts` turns the Surface into the actual machine path. Its output:

```ts
interface Toolpath {
  count: number
  pos:  Float32Array   // x, y, z per point (3 × count), mm
  e:    Float32Array   // clay extruded on the move ending at each point
  feed: Float32Array   // speed, mm/min
  kind: Uint8Array     // MoveKind: Travel | Base | Wall
  time: Float32Array   // cumulative seconds (for playback)
  stats, warnings
}
```

It's built in two phases:

- **Base.** A series of layers of concentric closed rings, generated centre-outwards.
  - The rings **tween** from a small circle to the textured outer edge: shape and texture fade in with the ring index.
  - Line-fill layers can alternate with the rings: scan lines clipped to the base outline, at the angle that lets
    them start nearest the nozzle.
  - Ring seams are spread out by the **golden angle** (≈137.5°) so they don't stack up.
  - Consecutive pieces are joined by a short **bridge** if they're close, or by a **lift** (travel move) if not.
- **Wall.** **One continuous helix.**
  - Step `i` is at angle `θ = i · 2π / N` (N = points per revolution).
  - Its height is `z = z₀ + h · i / N`, so it climbs exactly one layer height `h` per lap.
  - Its radius is `surface.radius(θ, z)`.
  - It starts with a flat lap whose flow ramps up, and ends with a flat, tapering lap to level the rim.

Extrusion per move is `E = length × k × h × nozzle × flow`. `k` is an empirical constant, calibrated from a real
print, that converts bead cross-section into extruder units.

While building the path, **validation** checks:

- the bed diameter and the printer height;
- the removable shelf;
- overhang angle;
- texture resolution against points per revolution;
- the job size;
- for lofts, layer thickness and lap tilt.

These become the warning cards in the app.

## Concurrency: keeping the UI smooth {#concurrency}

JavaScript in a page runs on a single **main thread**, which also handles clicks and drawing. A large toolpath
calculation there would freeze the page, so:

- **Web Worker.** `src/workers/toolpath.worker.ts` runs `generateToolpath` on a background thread. The `useToolpath`
  hook posts the Project to it and gets the Toolpath back.
- **Transferables.** The result's typed-array buffers are **transferred**, not copied: ownership moves to the main
  thread in constant time, however big the path.
- **Latest wins.** Every request gets an id. While a job is running, only the newest pending Project is kept;
  anything older is dropped. When results arrive, only the newest is applied. Dragging a slider fast never builds
  up a queue.
- **`useDeferredValue`.** React renders the editors with the live Project, and the heavy views with a slightly
  deferred copy, so dragging a control point stays smooth even while the 3D view catches up.
- **Lazy work.** The Preview's bead mesh is only built when you open that view, on the main thread from the finished
  Toolpath.

## Rendering {#rendering}

- **WebGL via three.js.** Every 3D view is a React Three Fiber `<Canvas>`: the scene is React components (`<mesh>`,
  `<group>`, `<Line>`) that R3F turns into three.js objects.
- **Coordinates.** The printer uses millimetres with **Z up**; three.js uses **Y up**. Print (x, y, z) is mapped to
  three.js (x, z, −y) wherever the two meet.
- **3D view.** The vase mesh is built by sampling `surface.radius` on an angle × height grid into a `BufferGeometry`.
- **Toolpath view.** The path is drawn as lines coloured by move kind or by the flow heatmap. Playback reveals the
  path up to a time using the cumulative `time` array.
- **Preview.** `src/core/bead.ts` **sweeps** a rounded-rectangle cross-section along every extruding move, producing a
  tube mesh (positions, normals, indices) of up to 250,000 path points. A `drawUpTo` index table lets playback show
  the print growing by drawing only part of the index buffer, with no re-meshing.
- **2D editors.** The Profile and Sections editors are plain **SVG** drawn by React, with pointer events for dragging
  and the 2D gumball.

## Inputs and outputs {#io}

- **Imports.**
  - STL: three.js `STLLoader`.
  - STEP: **OpenCascade**, the open-source CAD kernel, compiled to **WebAssembly** (≈7.6 MB) and loaded only when you
    first import a STEP file.
  - DXF: `dxf-parser`.
  - SVG: parsed and measured by the browser's own SVG engine.
  - Files are read locally with the File API (drag and drop or the picker); nothing leaves the machine.
- **G-code.** `generateGcode` walks the Toolpath and writes one line per point, using the WASP dialect: millimetres
  (`G21`), absolute positions (`G90`), relative extrusion (`M83`), lines like `G1 F700 X… Y… Z… E…`. The user's
  start and end G-code wrap the moves.
- **Downloads.** Files are created in memory as **Blobs** and downloaded via a temporary object URL.
- **PDF report.** jsPDF is **code-split**, loaded only when you ask for a report. The pictures come from an
  offscreen three.js renderer and are exported as JPEGs.
- **Video.** The showcase animation is rendered frame by frame and encoded to MP4 with Mediabunny and the browser's
  WebCodecs API.

**Code splitting / lazy loading:** big, rarely used libraries (jsPDF, fflate, Mediabunny, OpenCascade) are loaded
with dynamic `import()` only when needed, so the app's first load stays small.

## Offline and installable: the PWA {#pwa}

Mud Wire is a **Progressive Web App**. `vite-plugin-pwa` generates:

- a **web app manifest** (name, icons, colours), so browsers offer "Install";
- a **service worker** (Workbox): a script that sits between the page and the network and **precaches** every app
  file, including the WebAssembly STEP reader. After the first visit, the app loads from the cache and works with no
  connection. Updates are fetched in the background and applied automatically (`autoUpdate`).

The service worker deliberately ignores `/docs` and `/preview`, so those are always fetched fresh.

## Build, test and deploy {#build}

- **Dev.** `npm run dev` starts Vite's dev server with **hot module replacement**: edits appear in the browser
  instantly, without losing state.
- **Build.** `npm run build` runs three steps:
  1. `tsc` type-checks the whole project.
  2. `vite build` bundles, tree-shakes and minifies into `dist/`.
  3. `vitepress build` renders these docs into `dist/docs/`.
- **Build-time constants.** Vite injects values like the build date (`__BUILD_DATE__`) and whether this is the preview
  build (`__PREVIEW__`). The preview build saves to its own storage key, so trying it never touches your real design.
- **Tests.** Vitest runs the `src/core/*.test.ts` suites in Node. Because the core is pure, tests just call functions
  and check numbers. Real examples: "the spiral rises exactly one layer per revolution", "E per mm matches the calibration
  print", "clamps absurd settings from a session file", "every help card links to a real docs heading".
- **CI/CD.** A **GitHub Actions** workflow runs on every push to `main`:
  1. Install with `npm ci`, run the tests, then build.
  2. If the `non-planar` branch exists, check it out, test and build it into `dist/preview/`.
  3. Upload `dist/` and publish it to **GitHub Pages**, a static file host. If a test fails, nothing is published.

## Life of an edit {#trace}

What happens, step by step, when you drag a control point in the Profile view:

1. **Pointer event.** The SVG editor turns the mouse position into millimetres and calls `movePoint(i, { z, r })`.
2. **Store action.** Zustand builds a new Project. Only the changed point, the `points` array and the objects above it
   are new; everything else is shared.
3. **Side effects.**
   - The history subscriber records the old Project for undo.
   - `persist` schedules an autosave 600 ms later.
4. **React re-render.** Components subscribed to `project` re-render.
   - The profile LUT is rebuilt (memoised on `points`).
   - `makeSurface` builds a new Surface.
   - The Profile and 3D views redraw from it.
5. **Worker.** `useToolpath` posts the new Project to the worker (or queues it, if a job is still running). The worker
   runs `generateToolpath` and transfers the typed arrays back.
6. **Results.** If that answer is still the newest, the Toolpath view, stats, warnings and flow heatmap update.
   G-code isn't generated until you press **Export**.

All of that happens in your browser, typically in a few tens of milliseconds, many times a second while you drag.
