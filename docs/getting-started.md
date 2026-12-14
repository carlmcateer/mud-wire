# Your first vase

This walk-through uses **Simple** mode, which shows only the settings a first vase needs. (The switch is in the top
bar; see [Advanced mode](./advanced#modes).)

<Clip id="welcome.overview" caption="The whole process: shape, texture, slice, base, export." />

## 1. Open Mud Wire {#open}

Go to **[carlmcateer.github.io/mud-wire](https://carlmcateer.github.io/mud-wire/)**. On a computer, Chrome or Edge can
*install* it from the address bar so it opens like an app and works offline.

A **welcome screen** opens first. Choose **Continue** to carry on with the design you left, or **Start a new vase** for
a clean one (⌘Z / Ctrl+Z brings the old design back). Tick *Don't show this for 24 hours* to skip it; the About box
(the ⓘ in the top bar) turns it back on, or opens it again.

The screen has three parts:

- the **top bar**: the four views (Profile, 3D, Toolpath, Preview) and **Export G-code**;
- the **sidebar**: six tabs, Start → Form → Texture → Slice → Base → Review, in the order you will use them;
- the **viewport**: the view you picked, with the key numbers in the corner.

## 2. Check the printer {#printer}

In **Start → Printer**, choose the printer you will use. Mud Wire checks your vase against its build volume and warns
you if it is too tall or too wide. The WASP 40100 LDM is selected to begin with.

<Clip id="start.printer" caption="The build volume turns red when the vase no longer fits." />

## 3. Shape it {#shape}

Open the **Form** tab.

1. Pick a **preset** (Vase, Cylinder, Bowl, Bottle or Tulip) as a starting point.
2. Set the **Height** and **Max diameter**. These are the size of the *fired* pot.
3. Check **Shrinkage compensation** matches your clay (13% to begin with). Mud Wire prints the vase larger so it
   shrinks to your size.
4. In the **Profile** view, drag the orange points to change the outline.

<Clip id="form.presets" caption="The presets: Vase, Cylinder, Bowl, Bottle and Tulip." />

<Clip id="form.points" caption="Each control point pulls the curve towards it." />

More in [Form](./form).

## 4. Add texture {#texture}

Open the **Texture** tab, pick a pattern such as **Waves**, and set its **Amplitude** (how deep it is). Start around 3 mm.
Try a little **Twist** (Form tab) to turn waves into spirals. More in [Texture](./texture).

<Clip id="texture.amplitude" caption="Amplitude: how far the texture moves the wall in and out." />

<Clip id="form.twist" caption="Twist turns the waves into spirals." />

## 5. Check the print settings {#slice}

In **Slice**, choose the **Nozzle** fitted to the printer. That sets sensible layer height and flow for it. In **Base**,
leave 3 solid layers and *Oversized* unless you know you want something else.

<Clip id="slice.nozzle" caption="The nozzle sets the bead width, layer height and flow." />

<Clip id="base.layers" caption="Solid base layers, then the spiral wall." />

## 6. Review and export {#export}

1. Switch to the **Toolpath** and **Preview** views to see exactly what will print.
2. Open the **Review** tab and read any **warnings**.
3. Press **Export G-code** and copy the file to the printer.

<Clip id="view.toolpath" caption="The Toolpath view: the base, then one continuous spiral." />

<Clip id="view.preview" caption="The Preview: the clay bead at its real width and layer height." />

See [Review and export](./review-and-export) for what each warning means and how to name files for the WASP.

## Saving your work {#sessions}

Mud Wire saves your design in the browser as you work, so it is still there next time on the same device. To keep a
copy, move it to another computer or share it, use **Start → Session → Save**: it writes a `.mudwire` file with the
whole design and every setting. **Open…** (or dragging the file onto the window) loads it back.

Changed something by mistake? **⌘Z** (Mac) or **Ctrl+Z** undoes it, and **⇧⌘Z** or **Ctrl+Y** redoes it. The ↶ and ↷
buttons in the top bar do the same. Undo covers every change to the design and the print settings, Open and Reset
included; one drag counts as one step. It remembers the last 100 steps, until you reload the page.
