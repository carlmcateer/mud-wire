# Form: size, shape and twist

The **Form** tab sets how big the vase is and what shape it has.

## Size {#size}

<Clip id="form.height" />

**Height** and **Max diameter** are the size of the finished, **fired** pot, measured at its widest point. Changing them
scales the whole outline.

**Lock proportions** links the two: change one and the other follows, so the shape stays the same and only the size
changes. Unlock it to make a vase taller without making it wider.

Below each field, Mud Wire tells you the size it will actually *print* at, which is larger because of shrinkage.

## Shrinkage compensation {#shrinkage}

<Clip id="form.shrinkage" />

Clay shrinks as it dries and is fired, typically by 10–15%. Enter your clay's shrinkage and Mud Wire scales the print up
so it ends up at the size you typed. In the Profile and 3D views, the solid shape is the fired size and the faint dashed
outline is the printed size.

::: tip Finding your clay's shrinkage
Check the clay's data sheet, or measure: draw a 100 mm line on a wet test tile, fire it, and measure it again. A line
that fires at 87 mm means 13% shrinkage.
:::

## Shape {#shape}

<Clip id="form.points" />

Most vases are a **revolved profile**: you draw half the outline (the right-hand side) in the **Profile** view, and
Mud Wire spins it round the centre line to make the form.

- **Presets** (Vase, Cylinder, Bowl, Bottle, Tulip) replace the outline with a starting shape.
- The orange **control points** pull a smooth curve towards them. **Drag** a point to move it, **double-click** the
  canvas to add one, and select a point and press **Delete** to remove it.
- The curve must keep rising: if it folds back down on itself, Mud Wire warns you.

Keep the wall from leaning out too fast. Wet clay sags when it overhangs more than about 30–35° from vertical, and
Mud Wire warns you when the shape goes past that (see [Troubleshooting](./troubleshooting#overhang)).

In [Advanced mode](./advanced#imports) you can also start from an SVG or DXF outline, or an STL or STEP model.

## Twist {#twist}

<Clip id="form.twist" />

**Total twist** turns the form and its texture as it rises: this many degrees from the foot to the rim. Negative numbers
twist the other way.

- A round, smooth vase looks the same twisted. Twist shows through **texture**: waves become spiral flutes.
- Shapes that are not round (an imported section, for example) twist in their outline too.
- Twisting makes textured walls slide sideways as they rise, so a big twist on a deep texture can overhang. Watch for
  the overhang warning.

Advanced mode adds **Build-up**, which decides whether the twist is even all the way up or gathers near the top, the
bottom or the middle.
