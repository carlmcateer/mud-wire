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

## Calibrating extrusion {#calibration}

Mud Wire works out how much clay to push for each millimetre of wall:

`E per mm = k × layer height × nozzle × flow`

The default **k = 0.0175** comes from a test print on the lab's WASP 40100 (8 mm nozzle, 3.5 mm layers).

If you find yourself turning the flow % up or down on the printer to get good walls, Mud Wire can learn from it:
enter that % in **Slice → Advanced → Calibrate from a print**, apply it, and set the printer back to 100%. Your next
files will be right at 100%. Use **Flow** for small per-clay tweaks.

## Start and end G-code {#gcode}

**Slice → Advanced** holds the lines written at the start and end of every file (units, homing and so on) and the
origin offset. Mud Wire writes G-code in the WASP dialect: millimetres, absolute positions, relative extrusion
(`G21`, `G90`, `M83`) and one `G1 F X Y Z E` move per line, centred on the bed. Change these only if you know your
printer needs it. **Reset slicing settings** puts everything back.
