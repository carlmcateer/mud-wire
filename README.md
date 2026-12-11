# Mud Wire

Design vases for clay printing and generate G-code for the WASP 40100 LDM — entirely in the browser.

- **Profile** — edit a revolved NURBS curve (drag points, double-click to add, Delete to remove, weights).
- **Textures** — Waves, Vertical waves, Bubbles, Alternative and Image (displacement from a picture), with a Z gradient.
  **Attractors** (Texture tab) grow or fade the texture near points and planes you place in the Profile view; a plane is
  the line you draw there, running straight through the vase.
- **Twist** (Form tab) — turns the whole form and its texture as it rises: total degrees and how it builds up (even, in,
  out, in-out). On a round profile it shows through the texture as spirals; sections and meshes twist in shape.
- **Slicing** — continuous spiral wall, G-code in the lab's WASP 40100 dialect (M83 relative E, `G1 F X Y Z E`).
- **Base** — concentric rings that tween from a centre circle out to the wall's shape and texture, joined by short bridges (no spiral tail gap).
  *Oversized* (default) prints the base 20 mm past the wall to trim back while leather-hard; *Fitted* makes each base layer follow the profile.
  *Rings + lines* alternates ring layers with back-and-forth line layers inside one perimeter.
- **Views** — 2D profile and 3D (fired size, with a faint ghost of the larger printed size), toolpath with playback, and a
  *Preview* of the printed clay bead. Light / dark / system theme.
- **Nozzles** — one preset per nozzle (Slice general tab). Only 8 mm is test-printed so far; the others are scaled from it
  and marked untested — edit `NOZZLE_PRESETS` in `src/core/defaults.ts` as the lab tests more.
- **Review** — print summary and warnings, a turntable *showcase* animation, and a one-page **PDF report** (views, summary,
  the nozzle needed) to pin by the printer.
- **Sessions** — *Save* writes a `.mudwire` file with the design, every setting and any imported shape; *Open…* (or drag the file onto the window) picks up where you left off.
- **Extruded section** — upload an SVG or DXF outline (top view). It is extruded vertically and the profile curve acts as the loft guide: at each height it sets the section's widest radius.
- **Imported mesh** — upload an STL or STEP to skip the design tools. It is centred, stood on the bed (choose Z/Y up and units) and sliced into one outer wall; the Shape panel is paused while it's in use. Textures still apply.
- Work also autosaves in the browser. Try the files in `samples/`.

## For fablab members

Open the site link, design, press **Export G-code**, copy the `.gcode` file to the printer.

> **File names matter:** the WASP 40100 rejects G-code files whose names contain brackets, e.g. `vase (2).gcode`
> ("WARNING there is a problem in file"). The app names exports like `vase_20261209_134502.gcode` so the browser never adds
> ` (2)`; if you rename a file, stick to letters, numbers, `-` and `_`.
In Chrome/Edge you can click the *Install* icon in the address bar to get it as an app that works offline.

## Calibrating extrusion

E per mm = `k × layer height × nozzle × flow`. The default k = 0.0175 comes from a test print on the lab's WASP 40100
(8 mm nozzle, 3.5 mm layers → ≈0.49 E/mm). If you have to change the flow % on the printer to get good walls, enter that %
in **Advanced → Calibrate from a print** and set the printer back to 100%. Use **Flow** for per-clay tweaks.

## Development

```sh
npm install
npm run dev      # http://localhost:5173
npm test         # geometry + G-code tests
npm run build    # static site in dist/
```

## Publishing (free)

1. Create a GitHub repository and push this folder to its `main` branch.
2. In the repo: *Settings → Pages → Source: GitHub Actions*.
3. Every push to `main` runs the tests and publishes to `https://<user>.github.io/<repo>/`.

STEP import uses [occt-import-js](https://github.com/kovacsv/occt-import-js) (OpenCascade, LGPL-2.1), loaded unmodified as a separate WASM file only when a STEP file is opened. DXF parsing uses dxf-parser (MIT).

Code layout: `src/core` (NURBS, outlines, surface, textures, toolpath, G-code — no UI), `src/import` (SVG, DXF, STL/STEP), `src/io` (session files), `src/ui` (React views), `src/state` (zustand store).
