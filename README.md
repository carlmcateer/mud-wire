# Mud Path

Design vases for clay printing and generate G-code for the WASP 40100 LDM — entirely in the browser.

- **Profile** — edit a revolved NURBS curve (drag points, double-click to add, Delete to remove, weights).
- **Textures** — Waves and Vertical waves (more coming soon).
- **Slicing** — continuous spiral wall + spiral solid base, G-code in the lab's WASP 40100 dialect (M83 relative E, `G1 F X Y Z E`).
- **Views** — 2D profile, 3D vase, toolpath preview with playback. Light / dark / system theme.
- **Sessions** — *Save* writes a `.mudpath` file with the design, every setting and any imported shape; *Open…* (or drag the file onto the window) picks up where you left off.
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

E per mm = `k × layer height × nozzle × flow`. The default k = 0.05 reproduces the reference print
(`reference/mud_pathTest 3.gcode`, ≈0.69 E/mm at 4 mm nozzle / 3.5 mm layers). Adjust **k** under *Advanced*
if walls come out thin or thick; use **Flow** for per-clay tweaks.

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
