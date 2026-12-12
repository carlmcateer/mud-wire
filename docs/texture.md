# Texture and attractors

The **Texture** tab adds a pattern to the wall. The texture is part of the toolpath itself: the nozzle moves in and out
as it winds up, so there is nothing to sculpt afterwards.

## Texture types {#types}

| Type | What it does |
| --- | --- |
| **None** | A smooth wall that follows the profile exactly. |
| **Waves** | Vertical flutes: the wall waves in and out around the vase. Add twist to make spirals. |
| **Vertical waves** | Waves that flip every few layers, stacking into a woven pattern. **Flip every N layers** sets how tall each band is. |
| **Bubbles** | Rounded bumps on a staggered grid. **Bubble width** and **height** set their size in mm; **Lock proportions** keeps their shape as you resize them. |
| **Alternative** | Raised and sunken cells that swap every few layers, like a checkerboard wrapped round the vase. |

<Clip id="texture.waves" caption="Waves" />

Advanced mode adds an **Image** texture (displacement from a picture) and a **Z gradient** that fades the texture
towards the top or bottom.

## Amplitude and count {#amplitude}

<Clip id="texture.amplitude" />

**Amplitude** is how far the texture pushes the wall in and out, in mm. Start around 2–4 mm. Deep textures look great,
but on a steep or overhanging wall they can make the clay sag.

**Waves around** (or **Cells around**) is how many repeats fit once round the vase. More gives a finer texture. A
very fine texture can be too small for a big nozzle to draw: if Mud Wire warns about "points per wave", use fewer
waves or ask for more points in Advanced mode.

## Attractors {#attractors}

<Clip id="attractor.point" />

Attractors let a texture appear in only part of the vase, or fade out where you don't want it.

- **Point**: a spot. The texture grows (or fades) near it and eases off with distance.
- **Plane**: a line you draw in the Profile view. It runs straight through the vase, so the texture follows a band
  along it. Drag its two ends to tilt or move it.

Each attractor has:

- **Grow or fade**: grow brings the texture out near it (orange); fade smooths it away (blue).
- **Reach**: how far its influence spreads, in mm. It fades smoothly to nothing at that distance.
- **Strength**: how strong it is at its centre.

With at least one grow attractor, **Away from grow attractors** sets how much texture is left everywhere else. At 0%,
the texture only appears near your grow attractors.

![A plane and a point in the Profile view](./images/attractors-profile.jpg)
![The result: bubbles along the plane and around the point](./images/attractors-3d.jpg)

Attractors are drawn in the Profile view and shown in the 3D view. Advanced mode adds the angle around the vase and
exact positions.
