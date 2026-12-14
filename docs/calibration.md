# Calibration kit {#kit}

Only the **8 mm** nozzle has been test-printed on the lab's WASP 40100. The other nozzle presets are scaled from it,
so they are a good start but not proven. The **calibration kit** prints small, standard test pieces, helps you judge
them, keeps a log of what you saw, and turns the results into a nozzle preset.

Open it from **Slice → Advanced → Open the calibration kit** (Advanced mode) or go to
[calibrate.html](https://carlmcateer.github.io/mud-wire/calibrate.html). Results are saved in your browser, separate
from your vase design.

A good order for a new nozzle:

1. **Distance test** to measure k for the nozzle and clay.
2. **Flow tower** at the new k, to fine-tune the flow.
3. **Feed tower** (or the **line matrix**) to find the best speed.

## Test settings {#setup}

Pick the **printer** and the **nozzle**: the nozzle loads its current preset (layer heights, feed rate, flow, k).
Change any value to test something else, such as a taller layer height. Every test uses these settings, except the
value the test itself steps through. Note the **clay** you use: it goes into the log with each result.

## Flow and feed towers {#tower}

A small cylinder printed as one continuous spiral on a solid disc. The wall is split into **bands** of a few layers;
each band uses the next value of the flow (flow tower) or the feed rate (feed tower). A small **bump** on the wall
marks the start of every band after the first, so you can count them from the bottom.

- **From / To / Step** set the values, e.g. flow 0.8 to 1.2 in steps of 0.05 (9 bands).
- **Layers per band**: 4 is enough to judge a wall; more makes each band taller.
- **Diameter**: 8 × the nozzle, at least 60 mm, to begin with.

Judge each band once the tower has firmed up a little:

- **Flow**: the best band has an even wall, layers fused with no gaps, and no bulging or ridges.
- **Feed**: the fastest band whose wall is still unbroken, with no tearing on the curve.

## Line matrix {#matrix}

One layer of straight lines on the bed: each **row** is a feed rate and each **column** a flow. It uses little clay
and prints in a couple of minutes, so it is a quick first look before a tower. Line **A1** is front left and starts
with a short tail towards the front; rows A, B, C… go back and columns 1, 2, 3… go right.

The best line is a full, round bead of about the nozzle's width, with no thin patches, tearing or blobs.

## Distance test {#distance}

A long zig-zag strip of known length printed at flow 1. From the strip's weight, the kit works out **k**, how much E
pushes 1 mm³ of clay, for this nozzle and clay:

`k = total E ÷ (mass ÷ density × 1000)`

1. Print the strip straight onto the bed, or onto a board you can weigh separately.
2. Lift the whole strip off while it is wet and weigh it in grams (without the board).
3. Enter the mass in **Record a result**. The kit shows the expected mass and the measured k.

The default **clay density** is 1.9 g/cm³, typical for wet throwing clay. For a better figure, weigh a known volume
of your clay (e.g. a 100 cm³ cup, levelled off).

## Results and presets {#results}

**Record a result** after each test: the best band or line, or the strip's weight, with notes. The **log** keeps them
in this browser; export it as a `.json` file to keep a copy or share it, and import it on another computer.

**Preset for this nozzle** shows the preset the newest results point to, next to the current one:

- **k** from the newest distance test;
- **flow** from the newest flow tower or matrix, converted to that k (what the print judged is the clay pushed,
  k × flow, so a new k changes the flow that gives the same wall);
- **feed rate** from the newest feed tower or matrix;
- **layer height** as tested.

**Use in editor** puts these settings into the editor's print settings to try on a real vase. **Copy code** gives
the row for the app's nozzle table (`NOZZLE_PRESETS` in `src/core/defaults.ts`), marked *tested*: send it to the
maintainer, or paste it in yourself, to make it the preset for everyone.
