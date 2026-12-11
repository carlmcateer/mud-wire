/**
 * Help for every control in Simple mode: the hover cards read it, and each topic links to a heading in the docs
 * site (docs/*.md). A topic with `clip` has a short looping clip in public/help/clips/<id>.mp4 (and .jpg poster),
 * made by the dev-only clip page (clips.html).
 */
export interface HelpTopic {
  title: string
  /** One to three plain sentences. */
  body: string
  /** Has a clip in public/help/clips/<id>.mp4. */
  clip?: boolean
  /** Docs page and heading anchor, e.g. 'texture#amplitude'. */
  docs: string
}

export const HELP = {
  // Top bar
  'view.profile': {
    title: 'Profile view',
    body: 'The vase in side view. Drag the orange control points to shape the wall; the faint dashed outline is the larger size it is printed at so it shrinks to the solid one when fired.',
    clip: true,
    docs: 'review-and-export#views',
  },
  'view.3d': {
    title: '3D view',
    body: 'The finished form with its texture and twist. Drag to orbit, scroll or pinch to zoom.',
    clip: true,
    docs: 'review-and-export#views',
  },
  'view.toolpath': {
    title: 'Toolpath view',
    body: 'The exact path the nozzle will follow: the base first, then one continuous spiral up the wall. Use the playback bar to watch it print.',
    clip: true,
    docs: 'review-and-export#views',
  },
  'view.preview': {
    title: 'Printed preview',
    body: 'A simulated clay bead along the toolpath, at its real width and layer height. The closest look at the finished print before you use any clay.',
    clip: true,
    docs: 'review-and-export#views',
  },
  'export.gcode': {
    title: 'Export G-code',
    body: 'Downloads the file for the printer. Its name has no spaces or brackets (the WASP rejects those), ending in the date and time.',
    docs: 'review-and-export#gcode',
  },
  'ui.mode': {
    title: 'Simple and Advanced',
    body: 'Simple shows what a first vase needs. Advanced shows every control. A hidden setting that has been changed stays visible, tagged Advanced, so nothing changes the print out of sight.',
    docs: 'advanced#modes',
  },

  // Start
  'start.session': {
    title: 'Sessions',
    body: 'Your work saves itself in this browser. Save a .mudwire file to keep a design, move it to another computer or share it; Open loads one back.',
    docs: 'getting-started#sessions',
  },
  'start.revolve': {
    title: 'Revolved profile',
    body: 'The usual way to make a vase: draw half the outline in the Profile view and Mud Wire spins it round the centre to make the form.',
    clip: true,
    docs: 'form#shape',
  },
  'start.printer': {
    title: 'Printer',
    body: 'Sets the build volume Mud Wire checks your vase against, and the printer the G-code is written for.',
    docs: 'getting-started#printer',
  },

  // Form
  'form.height': {
    title: 'Height',
    body: 'The finished, fired height. The print is made taller by the shrinkage so it fires to this size.',
    clip: true,
    docs: 'form#size',
  },
  'form.diameter': {
    title: 'Max diameter',
    body: 'The finished width at the widest point. Changing it scales the whole outline in or out.',
    clip: true,
    docs: 'form#size',
  },
  'form.lock': {
    title: 'Lock proportions',
    body: 'When locked, changing the height or the diameter scales the other one too, so the shape stays the same.',
    clip: true,
    docs: 'form#size',
  },
  'form.shrinkage': {
    title: 'Shrinkage compensation',
    body: 'Clay shrinks as it dries and fires. Enter how much yours shrinks and the print is scaled up to match; the sizes you type stay the fired size.',
    clip: true,
    docs: 'form#shrinkage',
  },
  'form.presets': {
    title: 'Shape presets',
    body: 'Starting outlines to adjust: vase, cylinder, bowl, bottle and tulip. Picking one replaces the current control points.',
    clip: true,
    docs: 'form#shape',
  },
  'form.points': {
    title: 'Control points',
    body: 'The orange points in the Profile view pull a smooth curve towards them. Drag to move, double-click the canvas to add one, select one and press Delete to remove it.',
    clip: true,
    docs: 'form#shape',
  },
  'form.twist': {
    title: 'Twist',
    body: 'Turns the form and its texture as it rises, by this many degrees from the foot to the rim. Negative twists the other way. A round, smooth vase only shows twist through its texture.',
    clip: true,
    docs: 'form#twist',
  },

  // Texture
  'texture.none': { title: 'No texture', body: 'A smooth wall that follows the profile exactly.', docs: 'texture#types' },
  'texture.waves': {
    title: 'Waves',
    body: 'Vertical flutes: the wall waves in and out around the vase. Add twist to turn them into spirals.',
    clip: true,
    docs: 'texture#types',
  },
  'texture.verticalWaves': {
    title: 'Vertical waves',
    body: 'Waves that flip every few layers, stacking into a woven pattern up the height.',
    clip: true,
    docs: 'texture#types',
  },
  'texture.bubbles': {
    title: 'Bubbles',
    body: 'Rounded bumps on a staggered grid, each row shifted half a bubble.',
    clip: true,
    docs: 'texture#types',
  },
  'texture.alternative': {
    title: 'Alternative',
    body: 'Raised and sunken cells that swap every few layers, like a checkerboard wrapped round the vase.',
    clip: true,
    docs: 'texture#types',
  },
  'texture.amplitude': {
    title: 'Amplitude',
    body: 'How far the texture pushes the wall in and out, in mm. Start small: deep textures on a steep wall can sag.',
    clip: true,
    docs: 'texture#amplitude',
  },
  'texture.count': {
    title: 'Waves around',
    body: 'How many waves (or cells) go once round the vase. More makes a finer texture.',
    clip: true,
    docs: 'texture#amplitude',
  },
  'texture.everyN': {
    title: 'Flip every N layers',
    body: 'How many layers each band lasts before the pattern swaps. Fewer layers make a tighter weave.',
    clip: true,
    docs: 'texture#types',
  },
  'texture.bubbleSize': {
    title: 'Bubble size',
    body: 'The width and height of each bubble, in mm.',
    clip: true,
    docs: 'texture#types',
  },

  // Attractors
  'attractor.point': {
    title: 'Point attractor',
    body: 'A spot that grows or fades the texture near it, easing off with distance. Drag it in the Profile view.',
    clip: true,
    docs: 'texture#attractors',
  },
  'attractor.plane': {
    title: 'Plane attractor',
    body: 'A line you draw in the Profile view that runs straight through the vase: the texture grows or fades in a band along it.',
    clip: true,
    docs: 'texture#attractors',
  },
  'attractor.effect': {
    title: 'Grow or fade',
    body: 'Grow brings the texture out near the attractor; fade smooths it away there. Grow attractors are orange, fade ones blue.',
    clip: true,
    docs: 'texture#attractors',
  },
  'attractor.reach': {
    title: 'Reach',
    body: 'How far the attractor’s influence spreads, in mm. It eases off smoothly to nothing at this distance.',
    clip: true,
    docs: 'texture#attractors',
  },
  'attractor.strength': {
    title: 'Strength',
    body: 'How strongly the attractor acts at its centre: 100% is full texture (grow) or none (fade).',
    clip: true,
    docs: 'texture#attractors',
  },
  'attractor.outside': {
    title: 'Away from grow attractors',
    body: 'The texture strength far from every grow attractor. At 0% the texture only appears near them.',
    clip: true,
    docs: 'texture#attractors',
  },

  // Slice
  'slice.nozzle': {
    title: 'Nozzle',
    body: 'Pick the nozzle fitted to the printer. It sets matching layer heights, feedrate, flow and base line width. Only the 8 mm preset has been tested on a real print so far.',
    clip: true,
    docs: 'slicing#nozzle',
  },
  'slice.layerHeight': {
    title: 'Layer height',
    body: 'How much the nozzle rises for each lap. Lower is finer and slower; stay under the nozzle size (about 40–50% of it works well).',
    clip: true,
    docs: 'slicing#layer-height',
  },
  'slice.flow': {
    title: 'Flow',
    body: 'Multiplies how much clay is pushed out. Raise it if walls are thin or gappy, lower it if they bulge.',
    clip: true,
    docs: 'slicing#flow',
  },

  // Base
  'base.layers': {
    title: 'Solid base layers',
    body: 'How many layers of solid floor are printed before the wall. 0 gives an open-bottomed form.',
    clip: true,
    docs: 'base#layers',
  },
  'base.size': {
    title: 'Base size',
    body: 'Oversized prints the floor wider than the vase so it sticks well; trim it back while the clay is leather-hard. Fitted keeps it exactly under the wall.',
    clip: true,
    docs: 'base#size',
  },

  // Review
  'review.summary': {
    title: 'Summary and warnings',
    body: 'The numbers for this print: sizes, time, clay. Warnings flag problems such as overhangs that sag or a vase too big for the printer.',
    docs: 'review-and-export#summary',
  },
  'review.gcode': {
    title: 'G-code',
    body: 'The file the printer runs. Copy it to the WASP and print it as it is: the extrusion settings are already in it.',
    docs: 'review-and-export#gcode',
  },
  'review.pdf': {
    title: 'PDF report',
    body: 'A one-page sheet with pictures of the vase and its settings: handy to print and keep next to the printer or in your sketchbook.',
    docs: 'review-and-export#pdf',
  },
  'review.showcase': {
    title: 'Showcase',
    body: 'A slow turntable that tells the story of the design: profile, form, texture, toolpath and the printed preview.',
    clip: true,
    docs: 'review-and-export#showcase',
  },
  'review.video': {
    title: 'Make video',
    body: 'Records the showcase as a 9:16 video for social media, with your design’s name and a small Mud Wire credit.',
    docs: 'review-and-export#showcase',
  },
  'review.share': {
    title: 'Share',
    body: 'Sends the video through your device’s share sheet, or offers links for the main social sites when the browser cannot share files.',
    docs: 'review-and-export#showcase',
  },
} satisfies Record<string, HelpTopic>

export type HelpId = keyof typeof HELP

export const DOCS_LIVE = 'https://carlmcateer.github.io/mud-wire/docs/'

/** The docs page for a topic. The dev server doesn't serve /docs, so in dev it points to the live site. */
export function docsUrl(id: HelpId): string {
  const [page, anchor] = HELP[id].docs.split('#')
  const base = import.meta.env.DEV ? DOCS_LIVE : `${import.meta.env.BASE_URL}docs/`
  return `${base}${page}${anchor ? `#${anchor}` : ''}`
}

/** Where a topic's clip and poster are served. */
export function clipUrl(id: HelpId, ext: 'mp4' | 'jpg'): string {
  return `${import.meta.env.BASE_URL}help/clips/${id}.${ext}`
}
