# Mud Wire

Design vases for clay printing and generate G-code for the WASP 40100 LDM — entirely in the browser, nothing uploaded.

**Open the app: https://carlmcateer.github.io/mud-wire/** · **Read the docs: https://carlmcateer.github.io/mud-wire/docs/**

![Mud Wire: a bottle with 150° of twisted waves in the 3D view, next to the Form tab](docs/images/hero-twist.jpg)

## Features

New visitors start in **Simple** mode, which shows only what a first vase needs: shape, size, texture, twist, attractors, nozzle, base and export. Switch to **Advanced** in the top bar to see every control. A hidden setting that has been changed from its default stays on screen, tagged *Advanced*, so nothing changes the print out of sight.

**Help as you go:** hover over any control for a moment and a card explains it, with a short clip of the setting in
action and a *Learn more* link into the [docs](https://carlmcateer.github.io/mud-wire/docs/). On phones, tap the ⓘ next
to a setting. Cards can be switched off in the card or the About box.

### Shape the form

- **Revolved profile** — drag the points of a NURBS curve in the Profile view (double-click to add, Delete to remove,
  weights pull the curve). Start from presets: vase, cylinder, bowl, bottle, tulip.
- **Extruded section** — upload an SVG or DXF outline (top view). The profile curve becomes the loft guide, setting the
  section's widest radius at each height.
- **Imported mesh** — upload an STL or STEP; it is centred, stood on the bed and sliced into one outer wall.
- **Size and shrinkage** — Height and Max diameter are the *fired* size, with an optional proportion lock. Shrinkage
  compensation scales the print up so it fires to that size; the Profile and 3D views show a faint ghost of the larger
  printed size. Works for imported meshes too.

### Twist

<img src="docs/images/twist-section.jpg" alt="An imported flower-shaped section twisted 60° up its height" width="360" align="right">

Turns the whole form and its texture as it rises (Form tab): total degrees, negative for the other way, and how it
builds up — even, in, out or in-out. A round profile shows twist through its texture as spiral flutes; sections and
meshes twist in shape. If the twist makes the wall slide out too fast for clay, the overhang warning says so.

<br clear="right">

### Textures and attractors

Waves, Vertical waves, Bubbles, Alternative (WASP-style cells) and Image (displacement from a picture), with a Z gradient
to fade the texture towards the top or bottom.

**Attractors** (Texture tab) grow or fade the texture near them. Place **points**, or draw a line in the Profile view
to make a **plane** that runs straight through the vase; drag the ends to tilt it. Each has a reach, a strength and an
angle around the vase, and the 3D view shows where they sit.

| Placing a plane and a point in the Profile view | The result: bubbles only along the plane and around the point |
| --- | --- |
| ![Profile view with a tilted plane attractor and a point attractor](docs/images/attractors-profile.jpg) | ![3D view: bubble texture in a diagonal band and a patch](docs/images/attractors-3d.jpg) |

### Slicing and base

- **Continuous spiral wall** — one unbroken path, with a thinner first layer (Slice tab) for good bed contact.
- **Nozzle presets** — one per nozzle. Only 8 mm is test-printed so far; the others are scaled from it and marked
  untested (edit `NOZZLE_PRESETS` in `src/core/defaults.ts` as the lab tests more).
- **Base** — concentric rings that tween from a centre circle out to the wall's shape and texture, joined by short
  bridges. *Rings + lines* alternates ring layers with back-and-forth line layers inside one perimeter. *Oversized*
  (default) prints the base 20 mm past the wall to trim back when leather-hard; *Fitted* follows the profile.

| Toolpath view, base in blue | First base layer: rings tweening out to the textured wall |
| --- | --- |
| ![Toolpath of a vase with alternating cell texture](docs/images/toolpath.jpg) | ![Close-up of the base rings](docs/images/base-rings.jpg) |

### Preview, review and downloads

![Preview of the printed clay bead with the Review tab's print summary](docs/images/preview-review.jpg)

- **Preview** — the printed clay bead swept along the toolpath, with playback, and an optional **flow heatmap** that
  shows where the wall gets more or less clay than a normal bead.
- **Review** — print summary, the nozzle needed and any warnings (overhangs, build volume, the WASP 40100 shelf above
  450 mm), and a one-page **PDF report** to pin by the printer.
- **Showcase and social video** — a turntable that goes from the profile to the form growing its texture and twist, the
  toolpath drawing itself and the printed preview. *Make video* renders it as a 1080 × 1920 MP4 for Reels, TikTok and
  Shorts, with a small "Made with Mud Wire by batchsizezero.com" credit and the project link, then *Share…* opens the phone's share sheet
  (or posts the link to X, LinkedIn, Facebook or Bluesky).
- **Downloads** — G-code, toolpath DXF, printed-bead STL, solid vase STL and the PDF, at printed or fired size, or a zip
  of everything with the session file.
- **Sessions** — *Save* writes a `.mudwire` file with the design, every setting and any imported shape; *Open…* (or drag
  the file onto the window) picks up where you left off. Work also autosaves in the browser.

Works on phones and tablets, in light or dark, and installs as an app that works offline. Try the files in `samples/`.

## For fablab members

Open the site link, design, press **Export G-code**, copy the `.gcode` file to the printer.

> **File names matter:** the WASP 40100 rejects G-code files whose names contain brackets, e.g. `vase (2).gcode`
> ("WARNING there is a problem in file"). The app names exports like `vase_20261209_134502.gcode` so the browser never adds
> ` (2)`; if you rename a file, stick to letters, numbers, `-` and `_`.

In Chrome/Edge you can click the *Install* icon in the address bar to get it as an app that works offline.

## Calibrating extrusion

E per mm = `k × layer height × nozzle × flow`, with k = 0.0175 from a test print on the lab's WASP 40100. See
[Advanced mode → Calibrating extrusion](https://carlmcateer.github.io/mud-wire/docs/advanced#calibration) in the docs.

## Development

```sh
npm install
npm run dev        # http://localhost:5173
npm test           # geometry, texture and G-code tests
npm run typecheck
npm run build      # app + docs, static site in dist/ (docs in dist/docs/)
npm run docs:dev   # the docs site on its own, with live reload
```

The docs are Markdown in `docs/`, built with [VitePress](https://vitepress.dev). The help cards' text is in
`src/help/topics.ts`; each topic links to a `{#anchor}` heading in the docs (a test checks they exist). The clips in
`public/help/clips/` are rendered from the app's own geometry: with `npm run dev` running, open `/clips.html` and press
*Render all and save* (specs in `src/help/clipSpecs.ts`).

Code layout: `src/core` (NURBS, outlines, surface, textures, toolpath, G-code — no UI), `src/import` (SVG, DXF,
STL/STEP), `src/io` (sessions, exports, PDF report), `src/ui` (React views), `src/state` (zustand store),
`src/workers` (toolpath off the UI thread).

## Publishing (free)

1. Create a GitHub repository and push this folder to its `main` branch.
2. In the repo: *Settings → Pages → Source: GitHub Actions*.
3. Every push to `main` runs the tests and publishes to `https://<user>.github.io/<repo>/`.

STEP import uses [occt-import-js](https://github.com/kovacsv/occt-import-js) (OpenCascade, LGPL-2.1), loaded unmodified as
a separate WASM file only when a STEP file is opened. DXF parsing uses dxf-parser (MIT); PDF reports use jsPDF (MIT); videos are encoded with
[Mediabunny](https://mediabunny.dev) (MPL-2.0, unmodified, loaded only when a video is made).
