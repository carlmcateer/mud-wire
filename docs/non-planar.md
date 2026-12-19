# Non-planar loft (experimental) {#loft}

::: warning Experimental
Non-planar printing is new and may change, and its G-code hasn't been test-printed yet: start small and watch the
first print closely.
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

- **Side view.** The vase's outline, every section and all their control points, seen from the front (X across, Z
  up). Click a section's curve to pick its whole section, or click points. Drag a section's label (on the left) up
  or down to change its height. **+** adds a section above the picked one, the bin removes it. The bottom section
  stays flat on the bed, at 0 mm.
- **From above.** The picked section's shape, with the sections below and above it dashed. Drag control points;
  double-click to add one, Delete removes the picked ones. **Pick all** picks every point of the section; **Reset
  shape** puts the points back on the shape the section was made from.
- **Height offsets.** The picked section unrolled round the vase, 0–360°, with its height offset at each angle. Drag a
  point up or down. The dashed line is what the tilt and wave tools add. **Reset heights** flattens the
  section again: no dragged offsets, tilt or wave.

## Picking points and the gumball {#gumball}

Click a control point to pick it; **Shift**-click adds or removes points, so you can pick several, even across
sections. In the side view, the top view and the height strip you can also **drag a box** over empty space to pick
the points inside it (**Shift** adds them to the picks). **⌘A** (Mac) or **Ctrl+A** picks every point in the view
under the mouse: all sections in the side and 3D views, the shown section in the top view and the height strip.
Clicking empty space or pressing **Esc** clears the picks. A **gumball** appears in the middle of the picked
points, coloured by axis (X red, Y green, Z blue):

- **Arrows** move the points along one axis.
- **Squares** slide them in a plane.
- **Arcs** turn them about an axis, through the gumball's middle.
- **Boxes** scale them along one axis, from the gumball's middle. Hold **Shift** while dragging a box to scale
  evenly: X and Y together in the top view, X, Y and Z together in the side and 3D views.

In the **3D view** (with the Form tab open) the vase turns see-through and shows every section's curve and points;
click a curve to pick its whole section. There the gumball has all of these handles. The other views show the
gumball with the axes they can see: the **side view** has the X and Z arrows and boxes, the XZ square and the arc
turning about Y; the **top view** has the X and Y arrows and boxes, the XY square and the arc turning about Z; the
**height strip** has a Z arrow and box, which change the points' height offsets.

When every point of a section is picked (not the bottom one), moving it up or down in the 3D view moves the section's
height, kept at least 10 mm from its neighbours. On a [symmetric](#symmetry) section each point's copies follow it;
with the whole section picked, the shape takes the move exactly, turning it turns the pattern too, and stretching it
one way (which can't stay symmetric) switches symmetry off for that section.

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

## Lap spacing {#spacing}

When one side of a section sits much higher than the other, the wall climbs faster on that side. Each lap is then
thick on the high side and thin on the low side. **Lap spacing** (Slicing) sets how far each lap climbs:

- **Fit limits** (the default) balances each lap: its thinnest and thickest points end up equally far from the layer
  height. A thin side is raised to the thinnest-layer limit where it can be, and the thick side never passes the
  thickest-layer limit. Where the loft climbs unevenly you get fewer, fuller laps. Where it climbs evenly, nothing
  changes.
- **Even** climbs the loft in equal steps, as before 0.15.

No spacing can change how *uneven* a lap is: that comes from the design. If the readout still shows very thin layers,
make the tilt between neighbouring sections smaller, or add a section to spread the change out.

## Steady clay flow {#steady-flow}

A clay extruder builds pressure slowly, so it can't follow a lap that asks for a little clay on one side and a lot
on the other. Thin layers come out torn and patchy. With **Steady clay flow** on (the default), the head speeds up
over thin layers and slows over thick ones, so the clay comes out at the same rate all the way round. Only the head
speed changes; each layer still gets the clay its thickness needs.

**Slowest** and **Fastest** limit the speed, as a % of the feedrate (50 % and 250 % to start with). Past them the
flow changes instead. Test the fastest speed on your printer before raising it: a thin bead laid too fast can
stretch and not bond. The stats panel shows the feed range the print uses.

## Nozzle collisions {#collisions}

On steep laps the nozzle itself can hit the clay. Going downhill, the rim of the tip rides through the bead it has
just laid, which sits higher behind it. Going uphill, the tip runs into the lap below, which rises ahead of it. Further
out, the cone above the tip can touch a lap that tilts up towards it.

Mud Wire models the outside of the nozzle and follows it along the path. Wherever it would press more than the
**allowance** (1 mm to start with) into clay laid earlier, that's a collision:

- The **Toolpath** view draws those moves in red. Its **Nozzle collisions** list shows each place, at its angle round the vase and its
  height range. Click one to jump there: the playback stops at the deepest point and the view turns to face it, with
  the nozzle drawn to scale (red where it hits). **Show** turns the overlay and list on or off; it starts on.
- The **Preview** view has the same list and **Show** switch, and colours the clay red where the nozzle hits it.
  The switch is shared: turning it off in one view turns it off in both.
- A warning in the stats panel counts them. It turns into an error when the deepest is 3 × the allowance.

Set the nozzle's shape under Slicing → Advanced → **Nozzle shape**. Measure it with calipers:

- **Tip Ø**: the outside of the straight tip (the bore + the wall on both sides). Picking a nozzle size sets it to the
  bore + 4 mm.
- **Tip length**: from the tip's end up to where the cone starts.
- **Cone angle**: the cone's slope from horizontal (45° to start with).
- **Body Ø**: the widest part above the cone.

To get rid of a collision, make the tilt between neighbouring sections gentler, spread it over more height with an
extra section, or use a nozzle with a longer, slimmer tip.

## Limits and warnings {#limits}

- **Layer thickness.** The stats panel (top right) shows the thinnest and thickest layer live, with a bar against
  the limits. It is highlighted while you edit the sections. Layers thinner than **25 %** or thicker than **200 %**
  of the layer height get a warning: thin ones may not stick, thick ones need more clay than the nozzle lays well.
  Set both limits under **Thinnest layer** and **Thickest layer** (Slicing → Advanced); **Fit limits** spacing
  works to them too. A layer below half the
  thinnest limit, or thicker than the nozzle diameter, is an error. Turn on the **flow heatmap** (Review → Inspect)
  to see where: with a loft it shows the layer thickness round every lap. Its **Auto** range fits the colours to your
  loft, so a few per cent of difference shows; pick **±50 %** for a coarser view that's the same for every design.
- **Tilt.** Laps that tilt more than **Max tilt** (Slicing → Advanced, 15° to start with) get a warning: the side
  of the nozzle may touch the clay below.
- **Folding back.** If one section's offsets reach past the next section's height, the layers would fold back on
  themselves. Move the sections apart or reduce the offsets.

Textures and the solid base work as usual. Twist and attractors aren't used in this mode yet.
