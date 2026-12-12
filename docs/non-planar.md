# Non-planar loft (experimental) {#loft}

::: warning Preview only
Non-planar printing is being tried out in the **preview** of Mud Wire. It may change, and its G-code
hasn't been test-printed yet: start small and watch the first print closely.
:::

In a normal Mud Wire vase every lap of the spiral climbs at the same rate all the way round, so every layer is the
same thickness. A **non-planar loft** lets the layers tilt and wave:

- The vase is a smooth surface through a stack of **sections**: closed curves at different heights.
- Each section's control points can move **across** (the shape) and **up and down** (its height offsets).
- The spiral follows the loft. Each lap is a blend of the section below and the section above it, so it rises and
  falls round the vase, more and more as it nears a wavy section.
- Where a layer is thicker, the printer lays **more clay**, and less where it's thinner: E per mm follows the gap down
  to the lap below.

Choose it under **Start → Form from → Non-planar loft** (Advanced mode). The Profile view becomes the Sections editor.

## The Sections editor {#sections}

- **Side view.** The vase's outline and every section. Click a section to pick it; drag it up or down. **+** adds a
  section above the picked one, the bin removes it. The bottom section stays flat on the bed, at 0 mm.
- **From above.** The picked section's shape, with the sections below and above it dashed. Drag control points;
  double-click to add one, Delete removes the picked one. **Reset shape** puts the points back on the shape the
  section was made from.
- **Height offsets.** The picked section unrolled round the vase, 0–360°, with its height offset at each angle. Drag a
  point up or down. The dashed line is what the tilt and wave tools add. **Reset heights** flattens the
  section again: no dragged offsets, tilt or wave.

## Shapes {#shapes}

A section starts as an **ellipse**, a **polygon** (with a corner rounding) or a **squircle** (between a circle and a
rounded square), sized by its width and depth and turned by its rotation. Dragging a point makes it **custom**.

Each section must go once round the vase's axis: a ray from the centre should cross it only once.

## Symmetry {#symmetry}

Tick **Symmetric points** to repeat the picked section's points round the vase:

- **Repeats round** sets how many copies (2 to 12; 1 with Mirror gives a single left–right mirror).
- **Mirror each repeat** reflects each copy across its spoke too, like a kaleidoscope.

Drag any point, in the top view or in the height strip, and all its copies follow; double-click and Delete add and
remove points with their copies. The top view shows the repeat edges (solid) and mirror lines (dashed), and lightly
fills the copies of the picked point.

Turning symmetry on rebuilds the section from its first slice (from 0° to the first repeat or mirror line), so it is
exactly symmetric straight away.

## Tilt and wave {#tilt-wave}

- **Tilt** slants the section like a tilted plane, rising by the angle towards the direction you give.
- **Wave** lifts and lowers it round the vase: 2 waves make a saddle, 3 or more a crown. The amplitude is the rise
  above, and the fall below, the section's height.

Both add to the offsets you drag by hand.

## Smoothness {#smoothness}

**G1**, **G2** and **G3** set how smoothly each section closes and how smoothly the loft passes up through the
sections: G1 keeps tangents continuous, G2 curvature, G3 the change of curvature as well. Higher continuity looks
softer but can overshoot between widely different sections. G3 needs at least 5 sections to take full effect.

## Limits and warnings {#limits}

- **Layer thickness.** Layers thinner than 40 % or thicker than 160 % of the layer height get a warning: thin ones
  may not stick, thick ones need more clay than the nozzle lays well. Turn on the **flow heatmap** (Review → Inspect)
  to see where: with a loft it shows the layer thickness round every lap.
- **Tilt.** Laps that tilt more than **Max tilt** (Slicing → Advanced, 15° to start with) get a warning: the side
  of the nozzle may touch the clay below.
- **Folding back.** If one section's offsets reach past the next section's height, the layers would fold back on
  themselves. Move the sections apart or reduce the offsets.

Textures and the solid base work as usual. Twist and attractors aren't used in this mode yet.
