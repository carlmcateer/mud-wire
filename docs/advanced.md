# Advanced mode

## Simple and Advanced {#modes}

The **Simple | Advanced** switch in the top bar (a sliders icon on phones) decides how many controls you see.

- **Simple** shows what a first vase needs. New visitors start here.
- **Advanced** shows every control.

Switching never changes your design. If a setting that Simple hides has been changed from its default (for example
by opening someone else's session), it stays on screen with a small **Advanced** tag, so nothing affects the print
out of sight.

## What Advanced adds {#adds}

| Tab | Extra controls |
| --- | --- |
| Start | Start from an SVG/DXF outline or an STL/STEP model. |
| Form | Control point weight; twist build-up (even, in, out, in-out). |
| Texture | Image texture; Z gradient; start offset; points per revolution; attractor angle and exact position. |
| Slice | First layer height; feedrate; extrusion calibration (k); travel speed; origin; start and end G-code. |
| Base | Pattern (rings, or rings + lines); base flow; margin past the wall; line width. |
| Review | Flow heatmap; toolpath DXF and STL downloads; fired or printed size; a zip of everything. |

## Imported outlines and models {#imports}

- **Extruded section**: upload an SVG or DXF drawing of the vase seen from above. The profile curve then sets how wide
  that outline is at each height, so a flower-shaped outline can swell and narrow like a vase.
- **Imported mesh**: upload an STL or STEP model. It is centred, stood on the bed and sliced into one outer wall. Size
  and shrinkage still apply.

You can also drag these files onto the window.

## Form {#form}

<Clip id="form.weight" />

- **Weight** (select a control point): how strongly that point pulls the curve towards itself. Above 1 gives a
  tighter bend at the point; below 1 softens it.
- **Twist build-up**: how the total twist is spread up the height. *Even* turns the same amount every layer, *In*
  gathers the turn near the top, *Out* near the bottom, and *In-out* in the middle.

<Clip id="form.twistEasing" />

## Image texture {#image}

<Clip id="texture.image" />

The **Image** texture pushes the wall out from a picture (PNG, JPG or BMP): black is the full amplitude and white
leaves the wall smooth. Bold, high-contrast pictures work best; fine detail is lost at clay-bead scale.

- **Fit**: *Wrap* stretches the picture once round the vase and over its height. *Tile* repeats it in tiles of a set
  width, keeping the picture's proportions.
- **Scale** (Wrap): 100% covers the vase once; smaller sizes repeat it. **Tile width** (Tile): rounded so whole tiles
  fit round the widest part.
- **Horizontal / vertical position** slide the picture round the vase or up it.
- **Repeat horizontally / vertically**: whether a smaller picture repeats, or leaves the rest of the wall smooth.
- **Invert** swaps light and dark, so white pushes out.

<Clip id="texture.imageFit" />

## Z gradient {#gradient}

<Clip id="texture.gradientPeak" />

Fades the texture with height. **Strength** is how much it fades (0 = the same all the way up, 100 = fading to
nothing). **Peak** is where the texture is strongest: 0 at the foot, 50 in the middle, 100 at the rim.

## More texture settings {#texture}

- **Start offset** (Vertical waves, Alternative): shifts where the first band of the woven pattern begins, in layers.
- **Points per revolution**: how many points make up each lap of the wall. A fine texture needs about 5 per wave, or
  it prints jagged; more points make a larger file. In Simple mode this setting appears by itself when the "points per
  wave" warning shows.

<Clip id="texture.pointsPerRev" />

## Attractors {#attractors}

<Clip id="attractor.angle" />

- **Around the vase** turns an attractor about the vase's axis, so it can act on the back or the sides. 0° is the side
  facing you in the Profile view.
- **Height** and **From axis** place a point attractor exactly, in mm, instead of dragging it.

## Slicing {#slicing}

- **Toolpath**: *Spiral* prints the wall as one continuous climbing path. Flat layers are planned.
- **First layer height**: the first layer is pressed thinner onto the bed (40% of the nozzle to begin with) so it
  sticks; later layers stack the full layer height on it.
- **Feedrate**: printing speed in mm per minute. Slower gives the clay time to settle; faster can tear thin walls.

## Calibrating extrusion {#calibration}

Mud Wire works out how much clay to push for each millimetre of wall:

`E per mm = k × layer height × nozzle × flow`

The default **k = 0.0175** comes from a test print on the lab's WASP 40100 (8 mm nozzle, 3.5 mm layers).

If you find yourself turning the flow % up or down on the printer to get good walls, Mud Wire can learn from it:
enter that % in **Slice → Advanced → Calibrate from a print**, apply it, and set the printer back to 100%. Your next
files will be right at 100%. Use **Flow** for small per-clay tweaks.

To calibrate a whole nozzle (flow, feed rate and k) with test prints, use the [calibration kit](./calibration).

## Start and end G-code {#gcode}

**Slice → Advanced** holds the lines written at the start and end of every file (units, homing and so on) and the
origin offset. Mud Wire writes G-code in the WASP dialect: millimetres, absolute positions, relative extrusion
(`G21`, `G90`, `M83`) and one `G1 F X Y Z E` move per line, centred on the bed. Change these only if you know your
printer needs it.

- **Travel feedrate**: the speed of moves that don't print, such as the lift between the base and the wall.
- **Origin X / Y**: where the vase's centre sits, in mm from the bed centre.
- **Reset slicing settings** puts every slicing, base and G-code setting back to the defaults (8 mm nozzle). The
  form and texture are kept.

## Base {#base}

<Clip id="base.pattern" />

- **Pattern**: *Rings* makes every base layer from rings growing out to the wall. *Rings + lines* alternates them
  with layers of back-and-forth lines inside one perimeter, which bond the floor together.
- **Base flow**: extra flow on the base lines only, so the floor fuses solid. 1.0 printed well with the 8 mm nozzle.
- **Extra past the wall** (Oversized base): how far the base reaches beyond the wall. Wider grips the bed better
  but means more to trim.
- **Line width**: the distance between base lines. It is set to the nozzle size when you pick a nozzle.

<Clip id="base.margin" />

## Review {#review}

- **Flow heatmap** colours the Toolpath and Preview views by flow compared with a normal wall bead: blue is less clay,
  green normal, red more. It shows the base flow, the thin first layer and the wall's start ramp and rim taper.
  The colours use a log scale centred on 100 %, so half and double the clay are equally far from green. The buttons
  under the key set its range: **Auto** fits it to the wall of this print (at least ±5 %, ignoring the start ramp and
  rim taper), so even small differences show; **±10 %**, **±25 %** and **±50 %** fix it, so two designs can be compared.
  Anything beyond the range takes the end colour.
- **Model size** chooses whether the DXF and STL files are at the printed (larger) size or the fired size. G-code is
  always the printed size.
- **Toolpath (DXF)**: the nozzle path as 3D lines, for CAD programs such as Rhino.
- **Printed preview (STL)**: the simulated clay bead as a 3D model, ribs and all.
- **3D model, solid (STL)**: the smooth designed form as a closed solid.
- **Download everything (.zip)**: the G-code, PDF report, DXF, both STLs and the session file in one file.
