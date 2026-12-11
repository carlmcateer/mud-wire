# Review and export

## The four views {#views}

The top bar switches between four views of the same design:

| View | Shows |
| --- | --- |
| **Profile** | The outline in side view, where you drag control points and attractors. The dashed outline is the larger printed size. |
| **3D** | The finished form with texture and twist. Drag to orbit, scroll or pinch to zoom. |
| **Toolpath** | The exact path the nozzle follows: the base, then one continuous spiral. The playback bar lets you watch it print. |
| **Preview** | A simulated clay bead along the toolpath, at its real width and layer height: the closest thing to the finished print. |

<Clip id="view.toolpath" caption="The Toolpath view" />

## Summary and warnings {#summary}

The **Review** tab lists the numbers for this print: fired and printed size, the base, layers, revolutions, print time,
path length and roughly how much clay it needs. Below them are any **warnings**. Read them before you print. Each is
explained in [Troubleshooting](./troubleshooting).

## G-code {#gcode}

**Export G-code** (top bar) or **Review → Download → G-code** saves the file the printer runs. Copy it to the WASP and
print it as it is: the extrusion settings are already inside.

::: warning File names matter on the WASP 40100
The printer rejects files whose names contain **brackets or spaces**, such as `vase (2).gcode`. Mud Wire names files
like `vase_20261209_134502.gcode` so the browser never adds ` (2)`. If you rename a file, use only letters, numbers,
`-` and `_`.
:::

## PDF report {#pdf}

**PDF report** makes a one-page sheet with pictures of the vase and its settings. Print it and keep it by the printer,
or in your sketchbook next to the fired piece.

## Showcase and video {#showcase}

<Clip id="review.showcase" />

**Play showcase** runs a slow turntable that tells the story of the design: the profile, the form growing its texture
and twist, the toolpath drawing itself, and the printed preview. Press Esc or click to stop it.

**Make video** records the showcase as a vertical 1080 × 1920 video for Instagram Reels, TikTok or YouTube Shorts,
with your design's name and a small "Made with Mud Wire" credit. **Share…** opens your phone's share sheet. Where the
browser can't share files, it offers links for X, LinkedIn, Facebook and Bluesky instead.
