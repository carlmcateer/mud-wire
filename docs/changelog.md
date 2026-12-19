# Changelog

What changed in each version of Mud Wire, newest first. Your version number is in the About box (the ⓘ in the top
bar).

## 0.16.1 · 19 December 2026 {#v0-16-1}

- The **Preview** view can show nozzle collisions too: the clay turns red where the nozzle hits it, with the same
  list to jump from and the same **Show** switch as the Toolpath view.

## 0.16.0 · 19 December 2026 {#v0-16-0}

- **Nozzle collision check.** Mud Wire models the outside of the nozzle (tip, cone and body) and warns wherever it would
  press into clay laid earlier: steep laps can make the tip rim drag through the fresh bead, or run into the lap below.
  The Toolpath view draws those moves in red, with a list of the places that you can jump to. It's on by default and
  can be hidden. Set your nozzle's measurements under Slicing → Advanced → **Nozzle shape**. See
  [Nozzle collisions](./non-planar#collisions).
- The playback nozzle in the Toolpath view is now drawn to the nozzle's real shape.

## 0.15.0 · 18 December 2026 {#v0-15-0}

From the first non-planar test print: where one side of the wall climbed much faster than the other, the thin side
came out torn and patchy.

- **Fit limits lap spacing** for non-planar lofts (the new default). Each lap climbs as far as balances its thin and
  thick sides, inside the layer limits, so uneven lofts get fewer, fuller laps. **Even** keeps the old spacing. See
  [Lap spacing](./non-planar#spacing).
- **Steady clay flow** for non-planar lofts (on by default). The head speeds up over thin layers and slows over thick
  ones, so the extruder runs at a steady rate. The speed stays between 50 % and 250 % of the feedrate (adjustable).
  See [Steady clay flow](./non-planar#steady-flow).

## 0.14.0 · 18 December 2026 {#v0-14-0}

- **Live layer heights on a non-planar loft.** The stats panel shows the thinnest and thickest layer as you edit,
  with a bar against the limits, highlighted while the sections are open in the Profile view.
- Thin and thick layer warnings now default to **25 %** and **200 %** of the layer height (they were 40 % and 160 %).
  Set them under Slicing → Advanced. A layer thicker than the nozzle is now an error. See
  [Limits and warnings](./non-planar#limits).

## 0.13.0 · 14 December 2026 {#v0-13-0}

- **A calibration kit** for the nozzles that haven't been test-printed yet. It prints a **flow or feed tower**, a
  **line matrix** of feed rates × flows, or a **distance test** strip you weigh to measure k. A result sheet goes to
  the printer with you, a log keeps what you saw, and the kit suggests the nozzle's preset from it. See
  [Calibration kit](./calibration); open it from Slice → Advanced.
- A nozzle preset can now carry its own extrusion constant k, once that nozzle has been measured.

## 0.12.0 · 14 December 2026 {#v0-12-0}

- **A welcome screen.** Each visit opens with a choice: carry on with your last design, or start a new vase (⌘Z / Ctrl+Z
  brings the old one back). It also shows the whole process in one short animation, reminds you that every control
  has a hover card, and lists what's new. Tick *Don't show this for 24 hours* to skip it for a day; the About box (ⓘ)
  turns it back on or opens it at any time. Hover the help box on it to see a hover card in action.
- **[Your first vase](./getting-started) has a clip for every step**, and the Printer setting has a hover clip of a
  vase outgrowing the build volume.
- The docs' **Open Mud Wire** link in the top bar works again.

## 0.11.0 · 14 December 2026 {#v0-11-0}

- **Non-planar loft (experimental).** A new form source (Start → Form from, Advanced mode): the vase is lofted
  through a stack of closed sections whose layers can tilt and wave. Edit it in the Sections editor (side view, top
  view and height offsets) or in the 3D view, with symmetric points, Reset shape and Reset heights for each section.
  See [Non-planar loft](./non-planar). Its G-code hasn't been test-printed yet.
- **Gumball** for the loft's control points, in the 3D view and in all three Sections editor views, each with the axes
  it can show: arrows move, squares slide, arcs turn, boxes scale (hold **Shift** to scale evenly).
- **Box selection** and **⌘A / Ctrl+A** to pick every point in a view.
- **Undo and redo.** ⌘Z / Ctrl+Z and ⇧⌘Z / Ctrl+Y, or the arrows in the top bar, for every design and print change;
  one drag is one step.
- **A more sensitive flow heatmap.** A log scale centred on 100 %, with an **Auto** range fitted to the print, or a
  fixed ±10, 25 or 50 %; the key shows the real percentages.
- [Behind the vibes](./behind-the-vibes): how Mud Wire works inside, for the curious.

## 0.10.2 · 12 December 2026 {#v0-10-2}

- **Bubble proportions lock.** In the Bubbles texture, *Lock proportions* resizes bubble width and height together,
  keeping their shape.
- A changelog in the docs (this page).

## 0.10.1 · 11 December 2026 {#v0-10-1}

- **Help cards for the Advanced controls.** Every control now has a hover card, in both Simple and Advanced mode:
  imports, point weight, twist build-up, the image texture, the Z gradient, points per revolution, attractor angle and
  position, slicing, calibration, G-code, the base settings, the heatmap and the extra downloads.
- 16 new clips. The base clips now show a tulip from low down, so the oversized flange and the base layers are easy to
  see; the base pattern and line width clips show the floor on its own, from above.
- The [Advanced mode](./advanced) page covers every Advanced control.

## 0.10.0 · 11 December 2026 {#v0-10-0}

- **Help as you go.** Hover over a control for a moment and a card explains it, with a short clip of the setting
  changing the vase and a *Learn more* link into these docs. On a phone, tap the ⓘ next to a setting. Cards can be
  hidden from the card itself or the About box.
- **These docs.** A guide to your first vase, every setting, exporting for the WASP and troubleshooting.

## 0.9.0 · 11 December 2026 {#v0-9-0}

- **Simple and Advanced modes.** Simple shows what a first vase needs; Advanced shows every control. New visitors
  start in Simple. A hidden setting that has been changed stays visible, tagged *Advanced*, so nothing changes the
  print out of sight.
- Starting from an SVG/DXF outline or an STL/STEP model is now an Advanced option.

## 0.8.0 · 11 December 2026 {#v0-8-0}

- **A livelier showcase.** The form starts plain, grows its texture up from the foot, then the twist turns in; the
  toolpath draws itself on.
- **Make video.** Records the showcase as a 1080 × 1920 video for Reels, TikTok and Shorts, with your design's name
  and a small "Made with Mud Wire" credit.
- **Share.** Sends the video through your phone's share sheet, or offers X, LinkedIn, Facebook and Bluesky links.

## 0.7.0 · 11 December 2026 {#v0-7-0}

- **Twist.** Turns the form and its texture as it rises, with even, in, out or in-out build-up. Waves become spirals.
- **Attractors.** Points and planes that grow or fade the texture near them, placed by dragging in the Profile view
  and shown in the 3D view.

## 0.6.0 · 10 December 2026 {#v0-6-0}

- **Slice tab** with a first layer height (40% of the nozzle to begin with), pressed thinner onto the bed.
- **Flow heatmap** for the Toolpath and Preview views.
- **Downloads.** G-code, toolpath DXF, printed-bead STL, solid STL and the PDF, at printed or fired size, or a zip
  of everything with the session file.
- Base flow now defaults to 1.0.
- **Phones.** The view now sits above the settings, and the top bar and panels fit a phone screen.

## 0.5.0 · 10 December 2026 {#v0-5-0}

- **New textures.** Bubbles, Alternative (cells that swap every few layers) and Image (from a picture).
- **Z gradient.** Fades any texture towards the top or bottom.
- **Fix:** the first lap of the wall no longer lays a full bead where it climbs off the base, which put too much clay
  at the seam.

## 0.4.0 · 9 December 2026 {#v0-4-0}

- **The app is now called Mud Wire** (it was Mud Path). Sessions save as `.mudwire`; old `.mudpath` files still open
  and your autosaved work carries over.
- **Tabs** down the side, in the order you use them.
- **Preview view.** A simulated clay bead along the toolpath, with playback.
- **Review tab.** Print summary, warnings, a turntable showcase and a one-page PDF report.
- **Nozzle presets.** One per nozzle; 8 mm is tested on a real print.
- **Sizes are fired sizes.** Height and diameter are what comes out of the kiln, with a faint ghost of the larger
  printed size; shrinkage defaults to 13% and also applies to imported models; height and diameter can be locked
  together.
- A warning to remove the WASP 40100's shelf for prints taller than 450 mm.
- New visitors start from a bottle with the settings of the lab's last good test print.

## 0.3.0 · 9 December 2026 {#v0-3-0}

- **Calibrated extrusion.** The amount of clay is now calibrated from the first print on the lab's WASP 40100, with a
  *Calibrate from a print* helper for other printers.
- **A new base.** Rings that grow from a centre circle out to the wall's shape and texture, joined by short bridges.
  *Oversized* (trim back later) or *Fitted*, and an optional *Rings + lines* pattern.
- **G-code the WASP accepts.** Files are named without spaces or brackets, and the file contents use only the
  characters and move format the printer expects.

## 0.2.0 · 9 December 2026 {#v0-2-0}

The first version, as **Mud Path**.

- Draw a vase as a revolved profile, start from an SVG/DXF outline or import an STL/STEP model.
- Waves and Vertical waves textures.
- A spiral base and one continuous spiral wall, with a toolpath view and playback.
- G-code for the WASP 40100.
- Save and open sessions; works offline and installs as an app.
