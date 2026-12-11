# Slicing

The **Slice** tab turns the form into the path the nozzle follows. Mud Wire always prints the wall as **one continuous
spiral**: the nozzle rises a little all the way round, so there is no seam and no stop-start.

## Nozzle {#nozzle}

<Clip id="slice.nozzle" />

Choose the nozzle fitted to the printer. Each nozzle has a **preset** that sets matching values for layer height, first
layer, feedrate, flow and the base line width. You can change them afterwards.

::: warning Only the 8 mm preset is tested
The 8 mm preset comes from a real test print. The others are scaled from it and marked *untested* until the lab has
printed with them. Watch the first layers closely when you use them.
:::

## Layer height {#layer-height}

<Clip id="slice.layerHeight" />

How much the nozzle rises for each lap round the vase. Smaller layers give a finer finish and take longer. Keep it
below the nozzle size: about 40–50% of the nozzle diameter works well (3.5 mm for an 8 mm nozzle). Mud Wire warns if it
is larger than the nozzle.

## Flow {#flow}

<Clip id="slice.flow" />

Multiplies how much clay is pushed out. Use it to tune for a particular clay:

- walls thin, gappy or tearing → raise flow a little (1.05–1.1);
- walls bulging or slumping → lower it a little.

If you always need the same change, calibrate instead (see [Advanced mode](./advanced#calibration)) so 1.0 is right
for your printer.
