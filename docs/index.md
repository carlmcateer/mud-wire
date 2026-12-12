---
layout: home
hero:
  name: Mud Wire
  text: Clay vases, from sketch to G-code
  tagline: Design a vase in your browser, check how it will print, and export G-code for the WASP 40100 clay printer. Nothing is uploaded.
  image:
    src: /icon.svg
    alt: Mud Wire
  actions:
    - theme: brand
      text: Your first vase
      link: /getting-started
    - theme: alt
      text: Open Mud Wire
      link: https://carlmcateer.github.io/mud-wire/
      target: _self
features:
  - title: Shape and size
    details: Drag a curve to shape the wall, set the fired size, and let Mud Wire scale the print up for shrinkage.
    link: /form
  - title: Texture, twist and attractors
    details: Waves, bubbles and woven cells, spiralled with twist, grown or faded in patches and bands.
    link: /texture
  - title: Print with confidence
    details: See the exact toolpath and a simulated clay bead, read the warnings, then export G-code the WASP accepts.
    link: /review-and-export
---

## What is Mud Wire? {#what}

![A twisted bottle in Mud Wire's 3D view](./images/hero-twist.jpg)

Mud Wire is a free web app for designing vases to print in clay. It runs entirely in your browser: open it, design, and
download a G-code file to copy to the printer. It was made for fablab members printing on a **WASP 40100 LDM**, and it
works on phones and tablets too.

Every vase is printed as **one continuous spiral**: a solid base first, then the wall winding up without stopping.
That is how clay printers like to work, and it is why Mud Wire only makes vase-like forms: open at the top, one wall
thick.

## How these docs are organised {#organisation}

- **[Your first vase](./getting-started)** walks through a whole design in Simple mode.
- **Designing**: [Form](./form) (size, shape, twist) and [Texture](./texture) (patterns and attractors).
- **Printing**: [Slicing](./slicing), [Base](./base), [Review and export](./review-and-export) and
  [Troubleshooting](./troubleshooting).
- **[Advanced mode](./advanced)** covers the expert settings, and the **[Changelog](./changelog)** lists what changed in each version.

::: tip Help inside the app
Hover over any control in Mud Wire for a moment and a card explains it, with a short clip. Its **Learn more** link opens
the matching section here. On a phone, tap the small ⓘ next to a setting.
:::
