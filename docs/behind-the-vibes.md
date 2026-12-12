# Behind the vibes

How Mud Wire turns the sliders you move into a file a clay printer can follow. You don't need any of this to make a
vase. It's here for the curious, and for anyone who wants to know *why* the app behaves the way it does.

## The big picture {#big-picture}

Everything flows one way, in four steps:

1. **Your design**: the numbers you set (height, shape points, texture, nozzle, layer height…).
2. **A surface**: a mathematical description of the vase wall.
3. **A toolpath**: the exact route the nozzle will travel, point by point.
4. **The outputs**: the G-code file for the printer, plus the views, the stats and the PDF report.

Change anything in step 1 and steps 2–4 are worked out again from scratch, usually in a fraction of a second. Nothing
is "drawn" by hand: the vase you see is always calculated from your settings.

Mud Wire runs entirely in your web browser. There's no server doing the work and nothing is uploaded: your design is
saved in the browser on your own device (and in `.mudwire` files when you save a session).

## 1. Your design {#design}

A design is just a small bundle of numbers, in two parts:

- **The form**: how tall and wide the vase is, its outline, the texture, the twist, the clay's shrinkage.
- **The print settings**: nozzle size, layer height, speed, flow, and how the base is built.

That's the whole thing. A `.mudwire` session file is these numbers written out as text, which is why it's tiny and
why opening one brings back the design exactly.

Every time a design is loaded, Mud Wire checks each number and nudges any that are out of range back into it, so an
old or damaged file can't break the app.

## 2. From numbers to a surface {#surface}

### The outline {#outline}

The outline you drag in the Profile view is a **NURBS curve**, the same kind of smooth curve used in Rhino and most
CAD software. You move a handful of **control points** and the curve bends smoothly between them, a bit like a flexible
ruler pulled towards each point. A point's **weight** says how hard it pulls.

Spin that outline round the centre and you get a smooth, round vase. That's called a **revolve**.

### Shrinkage {#shrinkage}

Clay shrinks as it dries and fires. You design at the *fired* size; behind the scenes Mud Wire scales everything up by
`1 ÷ (1 − shrinkage)`. With 13 % shrinkage that's about 1.15, so a 200 mm vase is printed at about 230 mm.

### Texture, twist and attractors {#texture}

Texture is added on top of the smooth wall. For any spot on the vase, given by its **angle** round the vase and its
**height**, a texture formula says how far to push the wall **out or in**, in millimetres. Waves, bubbles and image
textures are all just different formulas for that push.

- **Twist** turns each height a little further round, so the pattern spirals.
- **Attractors** and the **Z gradient** turn the texture up or down in some places, like a dimmer switch.

### The surface {#surface-function}

All of that is wrapped up into one question the rest of the app can ask:

> *At this angle and this height, how far from the centre is the wall?*

That question-and-answer is the **surface**. It doesn't matter whether the shape came from the outline, an imported
section, an imported 3D mesh or the non-planar loft: they all become a surface that answers the same question. That's
why every form source works with every texture, base and export.

## 3. From a surface to a toolpath {#toolpath}

A clay printer squeezes a continuous **bead** of clay out of a nozzle, like piping icing. The toolpath is the route the
nozzle follows, as a long list of points, each with:

- where to go (X, Y, Z in millimetres),
- how much clay to push out on the way there,
- how fast to move.

### The base {#base}

The base is built first, layer by layer, as **concentric rings** from the middle outwards (optionally swapping with
straight-line layers). The rings **tween**: the inner ones are plain circles and they gradually take on the vase's shape
and texture towards the edge, so the floor blends into the wall. Between rings the nozzle **bridges** a short gap
without stopping, or **lifts** over clay it has already laid when it has to cross it.

### The wall: one long spiral {#spiral}

The wall isn't printed as separate stacked layers. It's **one continuous spiral** (sometimes called "vase mode"): the
nozzle goes round and round, climbing a tiny bit at every step, so after one full lap it's exactly one layer higher.

At every step, Mud Wire asks the surface *"how far out is the wall here?"* and places the next point there. With, say,
200 points per lap and a 3 mm layer, a 250 mm vase is about 83 laps and 17,000 points. Clay never likes to stop and
start, so having no seams or pauses makes stronger, cleaner walls.

At the very top, the last lap flattens out and the flow tapers off to leave a level rim.

### How much clay? {#flow}

For each move Mud Wire works out how much clay to push out (the **E** value) from the length of the move:

```
clay per mm = k × layer height × nozzle width × flow
```

`k` is a calibration number measured from a real test print on the fablab's printer. It turns "the size of the bead"
into "how far to turn the extruder". **Flow** is your own adjustment on top (100 % = normal).

The **flow heatmap** colours each part of the path by how much clay it gets compared with a normal wall bead: green is
normal, blue is less, red is more.

### Warnings {#warnings}

While building the path, Mud Wire also checks it against what clay and the printer can do: overhangs that will sag,
a vase too wide for the bed or too tall for the printer (or tall enough that the printer's shelf has to come out), too
few points for a fine texture, layers tilting too far on a non-planar loft. Those are the yellow
and red cards next to the views.

### Doing the work in the background {#worker}

Calculating thousands of points takes a moment, so it runs in a **web worker**, a helper running separately inside
the browser. The page stays smooth while you drag a slider. If you change things faster than it can keep up, only
the newest result is shown.

## 4. The outputs {#outputs}

### G-code {#gcode}

G-code is the plain-text language most 3D printers read. Each line is one instruction. A Mud Wire file is mostly lines
like this:

```
G1 F700 X112.341 Y-48.902 Z36.750 E0.98210
```

That reads: *move in a straight line (`G1`) at 700 mm per minute (`F`) to this X, Y and Z, pushing out 0.98 units of
clay (`E`) on the way.* Thousands of these, one after another, trace the whole vase.

Around them sit the **start** and **end G-code** (homing the printer, setting units, and so on), which you can see
and change in the app. File names avoid spaces and brackets, because the WASP printer won't open files with them.

### The views {#views}

- **Profile** and **3D** draw the surface: the fired size solid, the printed size as a faint ghost.
- **Toolpath** draws the route itself as lines, and can play it back.
- **Preview** builds a 3D tube of clay along the path, so you see roughly how the printed bead will look.

The 3D views use **three.js**, a common library for drawing 3D graphics in the browser.

### Stats and report {#report}

Print time, path length and clay weight are added up from the toolpath: time from distance and speed, clay from the E
values. The **PDF report** draws the same views off-screen and puts them on a page with the settings.

## Saving, undo and offline use {#saving}

- **Autosave.** Your design is saved in the browser's local storage a moment after each change, so it's there next
  time on the same device and browser.
- **Undo.** Mud Wire keeps a copy of the design before each change (up to 100). One drag counts as one change. Undo
  swaps the previous copy back in. These copies live in memory only, so they're gone when you reload.
- **Offline.** Mud Wire is a **PWA** (progressive web app): after your first visit, the browser keeps a copy of the
  app, so it opens and works without the internet, and you can install it like an app.

## The pieces, for the very curious {#stack}

Mud Wire is written in **TypeScript** (JavaScript with types) using **React** for the controls, **three.js** for 3D,
and **Vite** to build it into a website hosted on GitHub Pages. The code is
[on GitHub](https://github.com/carlmcateer/mud-wire). The core maths (surface, toolpath, G-code) is kept apart from the
screens, and is checked by automated tests every time a change is published.
