# Troubleshooting

## Warnings in the app {#warnings}

Mud Wire checks every design and lists problems in **Review** (and in the corner of the viewport).

### Overhang {#overhang}

*"Overhang of 40° from vertical — wet clay usually sags beyond ~30–35°."*

Part of the wall leans out too far for wet clay to hold itself up. Make that part of the curve steeper in the Profile
view, reduce the texture amplitude or the twist, or accept some slumping as part of the look.

### Too tall or too wide {#size}

*"Height … exceeds the … limit"* or *"Vase reaches … mm across — the bed is …"*

The **printed** size (fired size plus shrinkage) doesn't fit the printer. Make the vase smaller, or check the shrinkage
value isn't too high.

### Remove the shelf {#shelf}

On the WASP 40100, prints taller than 450 mm need the printer's shelf removed first. Mud Wire reminds you when a design
is that tall.

### Profile folds back {#folds}

*"The profile folds back down on itself."* A control point is lower than the one before it. Drag the points so the
outline keeps rising.

### Layer height larger than the nozzle {#layer}

Layers taller than the nozzle won't stack well. Pick a smaller layer height, or a bigger nozzle.

### Narrow neck {#neck}

The top is very narrow for this nozzle, so the bead may pile up on itself. Widen the neck or use a smaller nozzle.

### Points per wave {#points}

*"Only 3 points per wave — raise points per revolution."* The texture is too fine for the number of points around each
lap, so it will look jagged. Use fewer waves, or raise **points per revolution** (it appears in the Texture tab when
this warning shows).

## At the printer {#printer}

### "There is a problem in file" {#file-name}

The WASP 40100 rejects file names with brackets or spaces. Rename the file using only letters, numbers, `-` and `_`.
See [G-code](./review-and-export#gcode).

### The base lifts or curls {#base-lifts}

Use an **Oversized** base so it has more grip, check the bed is level, and keep 3 or more base layers.

### Walls are thin or gappy {#thin}

Raise **Flow** slightly. If you always need the same correction, [calibrate](./advanced#calibration) instead.

### The vase slumps {#slump}

The clay may be too wet, the wall may overhang too much, or the texture may be too deep for the shape. Try a stiffer
clay, a steeper profile or less amplitude.
