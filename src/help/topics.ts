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
  'welcome.overview': {
    title: 'From profile to print',
    body: 'Shape the profile, add texture, slice it into one spiral on a solid base, then preview and export the G-code.',
    clip: true,
    docs: 'getting-started',
  },
  'guide.shape': {
    title: 'Shape it',
    body: 'Drag a control point in the Profile view and the 3D form follows.',
    clip: true,
    docs: 'getting-started#shape',
  },
  // Calibration kit (calibrate.html)
  'calib.setup': {
    title: 'Test settings',
    body: 'The nozzle and settings every test is printed with. Picking a nozzle loads its current preset; change the layer height or k here to test other values.',
    docs: 'calibration#setup',
  },
  'calib.flowTower': {
    title: 'Flow tower',
    body: 'A cylinder whose bands step through flow values at one feed rate. A bump marks the start of each band. Pick the band with the best wall: even, no gaps, no bulging.',
    docs: 'calibration#tower',
  },
  'calib.feedTower': {
    title: 'Feed tower',
    body: 'The same tower, stepping the feed rate instead of the flow. Pick the fastest band that still builds a clean, unbroken wall.',
    docs: 'calibration#tower',
  },
  'calib.matrix': {
    title: 'Line matrix',
    body: 'One layer of lines on the bed: rows are feed rates, columns are flows. Quick and cheap on clay. Pick the line with the best bead: full width, no tearing, no blobs.',
    docs: 'calibration#matrix',
  },
  'calib.distance': {
    title: 'Distance test',
    body: 'A strip of known length printed at flow 1. Lift it off, weigh it, and the kit works out k, the clay pushed per unit of E, for this nozzle and clay.',
    docs: 'calibration#distance',
  },
  'calib.record': {
    title: 'Record a result',
    body: 'Note which band or line looked best (or the strip’s weight) once the test is printed. Results stay in this browser; export the log to keep or share it.',
    docs: 'calibration#results',
  },
  'calib.suggest': {
    title: 'Preset suggestion',
    body: 'The nozzle preset the newest results point to. Copy it into the app’s nozzle table to make it the tested preset for everyone, or try it in the editor first.',
    docs: 'calibration#results',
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
    clip: true,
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
    body: 'The width and height of each bubble, in mm. Lock proportions to resize them together, keeping their shape.',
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

  // ---- Advanced mode ------------------------------------------------------------------------------------------

  // Start
  'start.section': {
    title: 'Extruded section',
    body: 'Start from an SVG or DXF outline of the vase seen from above. The profile curve then sets how wide that outline is at each height, so a flower or polygon can swell and narrow like a vase.',
    docs: 'advanced#imports',
  },
  'start.mesh': {
    title: 'Imported mesh',
    body: 'Start from an STL or STEP model. It is centred, stood on the bed and sliced into one outer wall; size and shrinkage still apply.',
    docs: 'advanced#imports',
  },
  'start.loft': {
    title: 'Non-planar loft (experimental)',
    body: 'Build the vase from sections stacked up its height, whose points can also move up and down. The spiral follows them, so layers tilt and change thickness round the vase; the clay follows the thickness.',
    docs: 'non-planar#loft',
  },
  'loft.continuity': {
    title: 'Smoothness (G1 / G2 / G3)',
    body: 'How smoothly each section curve closes and the loft passes up through the sections: G1 keeps tangents, G2 curvature, G3 the change of curvature too. Higher is softer, but can swing further between sections.',
    docs: 'non-planar#smoothness',
  },
  'loft.sections': {
    title: 'Sections',
    body: 'The curves the loft passes through, from the bed up. Pick one here or in the side view; drag it up or down there. The bottom section always lies flat on the bed.',
    docs: 'non-planar#sections',
  },
  'loft.shape': {
    title: 'Section shape',
    body: 'Start the picked section from an ellipse, a rounded polygon or a squircle, then size it. Dragging a control point in the top view makes it a custom shape.',
    docs: 'non-planar#shapes',
  },
  'loft.symmetry': {
    title: 'Symmetric points',
    body: 'Repeats the section’s points round the vase, each repeat mirrored if you like (a kaleidoscope). Drag one point and its copies follow, in the top view and in height. Turning it on rebuilds the section from its first slice.',
    docs: 'non-planar#symmetry',
  },
  'loft.tilt': {
    title: 'Tilt',
    body: 'Slants the whole section like a tilted plane: it rises by this angle towards the direction you set. Layers between it and its neighbours tilt gradually.',
    docs: 'non-planar#tilt-wave',
  },
  'loft.wave': {
    title: 'Wave',
    body: 'Lifts and lowers the section round the vase: 2 waves make a saddle, more a crown. Amplitude is the rise above (and fall below) the section height.',
    docs: 'non-planar#tilt-wave',
  },
  'loft.layerLimits': {
    title: 'Layer limits',
    body: 'On a loft the layers get thinner and thicker round the vase. Warn when a layer is thinner or thicker than these percentages of the layer height. Below half the thinnest limit, or thicker than the nozzle, is an error. The stats panel shows the live range.',
    docs: 'non-planar#limits',
  },
  'loft.spacing': {
    title: 'Lap spacing',
    body: 'Fit limits: each lap climbs as far as balances its thin and thick sides round the vase, keeping the thick side under the thickest-layer limit, so where the loft climbs unevenly you get fewer, fuller laps. Even: every lap climbs the loft by the same step, as before.',
    docs: 'non-planar#spacing',
  },
  'loft.steadyFlow': {
    title: 'Steady clay flow',
    body: 'The extruder can\'t speed up and slow down within a lap. With this on, the head speeds up over thin layers and slows over thick ones, so the clay comes out at a steady rate. Slowest and fastest are % of the feedrate; beyond them the flow changes instead.',
    docs: 'non-planar#steady-flow',
  },
  'nozzle.shape': {
    title: 'Nozzle shape',
    body: 'The outside of your nozzle, for the collision check: the straight tip\'s outer diameter and length, the cone\'s angle from horizontal above it, and the widest part of the body. Measure your nozzle with calipers; picking a nozzle size sets the tip to the bore + 4 mm. Allowance is how far the nozzle may press into soft clay before it counts.',
    docs: 'non-planar#collisions',
  },
  'toolpath.collisions': {
    title: 'Nozzle collisions',
    body: 'Places where the nozzle, following the path, would press into clay laid earlier: on steep laps the tip rim rides through the fresh bead behind it, or runs into the lap below rising ahead. Red on the path; click a place to jump there. Show turns the overlay on or off, in both the Toolpath and Preview views.',
    docs: 'non-planar#collisions',
  },
  'loft.maxSlope': {
    title: 'Max tilt',
    body: 'Warn when a lap tilts more than this along its path: steep laps can bring the side of the nozzle down onto the clay below. Set it from a test on your printer.',
    docs: 'non-planar#limits',
  },

  // Form
  'form.weight': {
    title: 'Control point weight',
    body: 'How strongly the selected point pulls the curve towards itself. Above 1 makes a tighter bend there; below 1 softens it.',
    clip: true,
    docs: 'advanced#form',
  },
  'form.twistEasing': {
    title: 'Twist build-up',
    body: 'How the twist is spread up the height: Even turns the same every layer; In gathers it near the top; Out near the bottom; In-out in the middle.',
    clip: true,
    docs: 'advanced#form',
  },

  // Texture
  'texture.image': {
    title: 'Image texture',
    body: 'Pushes the wall out from a picture: black is the full amplitude, white leaves the wall smooth. High-contrast pictures with bold shapes work best.',
    clip: true,
    docs: 'advanced#image',
  },
  'texture.imageFit': {
    title: 'Image fit',
    body: 'Wrap stretches the picture once round the vase and over its height. Tile repeats it in tiles of a set width, keeping its proportions.',
    clip: true,
    docs: 'advanced#image',
  },
  'texture.imageScale': {
    title: 'Image scale',
    body: 'Wrap: 100% covers the vase once; smaller repeats the picture (with Repeat on). Tile: the width of each tile, rounded so whole tiles fit round the widest part.',
    docs: 'advanced#image',
  },
  'texture.imagePosition': {
    title: 'Image position',
    body: 'Slides the picture round the vase (horizontal) or up and down it (vertical), as a percentage of its size.',
    clip: true,
    docs: 'advanced#image',
  },
  'texture.imageRepeat': {
    title: 'Repeat',
    body: 'Whether the picture repeats round the vase and up it when it is smaller than the wall. Off leaves the rest of the wall smooth.',
    docs: 'advanced#image',
  },
  'texture.imageInvert': {
    title: 'Invert',
    body: 'Swaps the picture’s light and dark, so white pushes the wall out and black stays smooth.',
    clip: true,
    docs: 'advanced#image',
  },
  'texture.startOffset': {
    title: 'Start offset',
    body: 'Shifts where the woven pattern’s first band begins, in layers. Use it to line the bands up with the foot or the rim.',
    clip: true,
    docs: 'advanced#texture',
  },
  'texture.gradientStrength': {
    title: 'Z gradient strength',
    body: 'Fades the texture away from its peak height. 0 keeps the same texture all the way up; 100 fades it to nothing at the far end.',
    clip: true,
    docs: 'advanced#gradient',
  },
  'texture.gradientPeak': {
    title: 'Z gradient peak',
    body: 'The height where the texture is strongest: 0 at the foot, 50 in the middle, 100 at the rim.',
    clip: true,
    docs: 'advanced#gradient',
  },
  'texture.pointsPerRev': {
    title: 'Points per revolution',
    body: 'How many points make up each lap of the wall. Fine textures need more (about 5 per wave) or they print jagged; more points make a larger file.',
    clip: true,
    docs: 'advanced#texture',
  },
  'attractor.angle': {
    title: 'Around the vase',
    body: 'Turns the attractor about the vase’s axis, so it can act on the back or the sides. 0° is the side facing you in the Profile view.',
    clip: true,
    docs: 'advanced#attractors',
  },
  'attractor.position': {
    title: 'Exact position',
    body: 'The point’s height and its distance from the axis, in mm, for placing it precisely instead of dragging.',
    clip: true,
    docs: 'advanced#attractors',
  },

  // Slice
  'slice.mode': {
    title: 'Toolpath mode',
    body: 'Spiral prints the wall as one continuous climbing path, with no seam. Flat layers are coming later.',
    docs: 'advanced#slicing',
  },
  'slice.firstLayer': {
    title: 'First layer height',
    body: 'The first layer is pressed thinner onto the bed so it sticks. Later layers stack the full layer height on top of it.',
    docs: 'advanced#slicing',
  },
  'slice.feedrate': {
    title: 'Feedrate',
    body: 'How fast the nozzle moves while printing, in mm per minute. Slower gives the clay time to settle; faster saves time but can tear thin walls.',
    docs: 'advanced#slicing',
  },
  'slice.k': {
    title: 'Extrusion calibration (k)',
    body: 'Converts wall length into extruder movement: E per mm = k × layer × nozzle × flow. 0.0175 is calibrated on the lab’s WASP 40100; change it only to calibrate a printer.',
    docs: 'advanced#calibration',
  },
  'slice.calibrate': {
    title: 'Calibrate from a print',
    body: 'Had to change the flow % on the printer to get good walls? Enter that % and Mud Wire adjusts k, so your next file is right at 100%.',
    docs: 'advanced#calibration',
  },
  'slice.travel': {
    title: 'Travel feedrate',
    body: 'How fast the nozzle moves when it is not printing, such as lifting between the base and the wall.',
    docs: 'advanced#gcode',
  },
  'slice.origin': {
    title: 'Origin',
    body: 'Where the vase’s centre sits on the bed, in mm from the bed centre. Leave at 0 to print in the middle.',
    docs: 'advanced#gcode',
  },
  'slice.gcode': {
    title: 'Start and end G-code',
    body: 'Lines written at the start and end of every file: units, homing and so on. Change them only if your printer needs something different; Reset restores the defaults.',
    docs: 'advanced#gcode',
  },
  'slice.reset': {
    title: 'Reset slicing settings',
    body: 'Puts every slicing, base and G-code setting back to the defaults (8 mm nozzle). The form and texture are kept.',
    docs: 'advanced#gcode',
  },

  // Base
  'base.pattern': {
    title: 'Base pattern',
    body: 'Rings prints every base layer as rings growing out to the wall. Rings + lines alternates them with layers of back-and-forth lines, which bond the floor together.',
    clip: true,
    docs: 'advanced#base',
  },
  'base.flow': {
    title: 'Base flow',
    body: 'Extra flow on the base lines only, so the floor fuses solid. 1.0 printed well with the 8 mm nozzle.',
    docs: 'advanced#base',
  },
  'base.margin': {
    title: 'Extra past the wall',
    body: 'How far an oversized base reaches past the wall, in mm. Wider grips the bed better but means more to trim.',
    clip: true,
    docs: 'advanced#base',
  },
  'base.lineWidth': {
    title: 'Base line width',
    body: 'The distance between base lines. It matches the nozzle when you pick one; smaller packs the lines tighter.',
    clip: true,
    docs: 'advanced#base',
  },

  // Review
  'review.heatmap': {
    title: 'Flow heatmap',
    body: 'Colours the Toolpath and Preview views by flow compared with a normal wall bead: blue is less clay, green normal, red more. Auto fits the colours to this print, so small differences show; ±10/25/50 % fix the range to compare designs.',
    docs: 'advanced#review',
  },
  'review.modelSize': {
    title: 'Model size',
    body: 'Whether the DXF and STL downloads are at the printed (larger) size or the fired size. G-code is always the printed size.',
    docs: 'advanced#review',
  },
  'review.dxf': {
    title: 'Toolpath (DXF)',
    body: 'The nozzle path as 3D lines, for CAD programs such as Rhino.',
    docs: 'advanced#review',
  },
  'review.beadStl': {
    title: 'Printed preview (STL)',
    body: 'The simulated clay bead as a 3D model: the print as it will come off the bed, ribs and all.',
    docs: 'advanced#review',
  },
  'review.modelStl': {
    title: '3D model, solid (STL)',
    body: 'The smooth designed form as a closed solid, for rendering or for other printers.',
    docs: 'advanced#review',
  },
  'review.zip': {
    title: 'Download everything',
    body: 'One zip with the G-code, PDF report, DXF, both STLs and the session file.',
    docs: 'advanced#review',
  },
} satisfies Record<string, HelpTopic>

export type HelpId = keyof typeof HELP

export const DOCS_LIVE = 'https://carlmcateer.github.io/mud-wire/docs/'

/** A docs page, e.g. 'changelog#v0-12-0'. The dev server doesn't serve /docs, so in dev it points to the live site. */
export function docsPageUrl(page = ''): string {
  const base = import.meta.env.DEV ? DOCS_LIVE : `${import.meta.env.BASE_URL}docs/`
  return `${base}${page}`
}

/** The docs page for a topic. */
export function docsUrl(id: HelpId): string {
  return docsPageUrl(HELP[id].docs)
}

/** Where a topic's clip and poster are served. */
export function clipUrl(id: HelpId, ext: 'mp4' | 'jpg'): string {
  return `${import.meta.env.BASE_URL}help/clips/${id}.${ext}`
}
