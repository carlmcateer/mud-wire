import { PRESETS, defaultProject, nozzlePreset } from '../core/defaults'
import { getPrinter } from '../core/printers'
import { makeSurface } from '../core/surface'
import { buildProfile, radiusAt } from '../core/profile'
import type { Attractor, Project, TextureImage } from '../core/types'
import type { ClipSpec } from './clipRender'

/** Dev-only: what each help clip shows. Rendered by clips.html into public/help/clips/. */

const lerp = (a: number, b: number, u: number) => a + (b - a) * u
const r1 = (v: number) => Math.round(v * 10) / 10

/** The default design (a bottle, 8 mm nozzle), changed by `f`. */
function make(f: (p: Project) => void = () => {}): Project {
  const p = defaultProject()
  f(p)
  return p
}
const preset = (id: string) => PRESETS.find((q) => q.id === id)!.points.map((q) => ({ ...q }))
const vase = (f: (p: Project) => void = () => {}) =>
  make((p) => {
    p.design.points = preset('vase')
    f(p)
  })
const waves = (f: (p: Project) => void = () => {}) =>
  vase((p) => {
    p.design.texture.type = 'waves'
    p.design.texture.amplitude = 4
    p.design.texture.count = 14
    f(p)
  })
const bubbles = (f: (p: Project) => void = () => {}) =>
  vase((p) => {
    p.design.texture.type = 'bubbles'
    p.design.texture.amplitude = 4
    p.design.texture.bubbleWidth = 16
    p.design.texture.bubbleHeight = 16
    p.print.pointsPerRev = 360
    f(p)
  })
/** A grow point on the wall facing the camera (angle 0), halfway up. */
function point(p: Project, over: Partial<Attractor> = {}): Attractor {
  const lut = buildProfile(p.design.points, 300)
  const z = lut.height * 0.5
  return { id: 'a1', kind: 'point', x: radiusAt(lut, z), z, x2: 0, z2: 0, angle: 0, radius: 50, effect: 'grow', strength: 100, ...over }
}
/** A tilted plane across the vase. */
function plane(p: Project, tilt: number, over: Partial<Attractor> = {}): Attractor {
  const lut = buildProfile(p.design.points, 300)
  const z = lut.height * 0.5
  return { id: 'a2', kind: 'plane', x: -lut.maxR - 30, z: z - tilt, x2: lut.maxR + 30, z2: z + tilt, angle: 0, radius: 22, effect: 'grow', strength: 100, ...over }
}
const onFront = { az: -25, spin: 50, el: 10 }
/** Base clips on a tall tulip: low down to see the base's edge, or from above to see its lines. */
const lowBase = { el: 9, spin: 35, y: 0.28, size: 230 }
const topBase = { el: 50, spin: 30, y: 0, size: 115 }
const tulip = (f: (p: Project) => void = () => {}) =>
  make((p) => {
    p.design.points = preset('tulip')
    f(p)
  })

/** A bold chevron picture for the image-texture clips (black pushes out). */
function chevrons(): TextureImage {
  const w = 128
  const h = 96
  let str = ''
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = (x + Math.abs((y % 32) - 16) * 1.5) % 32 < 13 ? 0 : 255
      str += String.fromCharCode(v)
    }
  return { name: 'chevrons.png', w, h, data: btoa(str) }
}
const imageVase = (f: (p: Project) => void = () => {}) =>
  vase((p) => {
    Object.assign(p.design.texture, { type: 'image', amplitude: 4, image: chevrons(), imageFit: 'wrap', imageScale: 100 })
    p.print.pointsPerRev = 400
    f(p)
  })

const scaled = (fz: number, fr: number) =>
  make((p) => {
    p.design.points = p.design.points.map((q) => ({ ...q, z: q.z * fz, r: q.r * fr }))
  })

export const CLIPS: ClipSpec[] = [
  // Views
  {
    id: 'view.profile',
    view: 'profile',
    highlight: 2,
    at: (u) => make((p) => (p.design.points[2] = { ...p.design.points[2], r: lerp(66, 40, u) })),
    caption: () => 'Drag a point to reshape',
  },
  { id: 'view.3d', view: 'form', project: waves((p) => (p.design.twist.degrees = 90)), camera: { spin: 90 }, caption: () => '3D view' },
  { id: 'view.toolpath', view: 'draw', seconds: 5, project: waves(), camera: { el: 20, spin: 50 }, caption: () => 'Toolpath view' },
  {
    id: 'view.preview',
    view: 'preview',
    project: waves(),
    camera: { el: 12, spin: 40 },
    caption: () => 'Printed preview',
  },

  // Start and form
  // "Your first vase" guide: the Vase preset (the design the later steps texture and slice), its belly pulled out
  // in the Profile view while the 3D follows.
  {
    id: 'guide.shape',
    view: 'split',
    seconds: 5,
    highlight: 2,
    at: (u) =>
      vase((p) => {
        const q = p.design.points[2]
        p.design.points[2] = { ...q, r: r1(lerp(q.r - 24, q.r, u)) }
      }),
    camera: { spin: 40, el: 16 },
    caption: () => 'Drag a point: the 3D follows',
  },
  {
    id: 'start.printer',
    view: 'form',
    seconds: 5,
    at: (u) =>
      vase((p) => {
        p.design.printerId = 'wasp2040'
        p.design.points = p.design.points.map((q) => ({ ...q, z: q.z * lerp(0.8, 1.3, u), r: q.r * lerp(0.8, 1.3, u) }))
      }),
    volume: { diameter: getPrinter('wasp2040').diameter, height: getPrinter('wasp2040').height },
    camera: { el: 16, spin: 30 },
    caption: (p) => {
      const s = makeSurface(p)
      const pr = getPrinter(p.design.printerId)
      const fits = s.height <= pr.height && s.maxR * 2 <= pr.diameter
      return `Ø ${Math.round(s.maxR * 2)} mm · ${fits ? `fits the ${pr.name}` : `too wide for the ${pr.name}`}`
    },
  },
  { id: 'start.revolve', view: 'revolve', project: vase(), camera: { az: 60, spin: 30, el: 18 }, caption: () => 'Profile spun round the axis' },
  {
    id: 'form.height',
    view: 'form',
    at: (u) => scaled(lerp(0.75, 1.15, u), 1),
    camera: { spin: 30 },
    caption: (p) => `Height ${Math.round(buildProfile(p.design.points, 200).height)} mm`,
  },
  {
    id: 'form.diameter',
    view: 'form',
    at: (u) => scaled(1, lerp(0.75, 1.3, u)),
    camera: { spin: 30 },
    caption: (p) => `Max diameter ${Math.round(buildProfile(p.design.points, 200).maxR * 2)} mm`,
  },
  {
    id: 'form.lock',
    view: 'form',
    at: (u) => scaled(lerp(0.75, 1.15, u), lerp(0.75, 1.15, u)),
    camera: { spin: 30 },
    caption: () => 'Proportions locked',
  },
  {
    id: 'form.shrinkage',
    view: 'profile',
    at: (u) => make((p) => (p.design.shrinkage = Math.round(lerp(0, 18, u)))),
    caption: (p) => `Shrinkage ${p.design.shrinkage}% · dashed = printed size`,
  },
  {
    id: 'form.presets',
    view: 'form',
    seconds: 6,
    steps: ['vase', 'cylinder', 'bowl', 'bottle', 'tulip'].map((id) => make((p) => (p.design.points = preset(id)))),
    camera: { spin: 30 },
    caption: (p) => PRESETS.find((q) => JSON.stringify(q.points) === JSON.stringify(p.design.points))?.label ?? '',
  },
  {
    id: 'form.points',
    view: 'profile',
    highlight: 3,
    at: (u) =>
      make((p) => {
        const q = p.design.points[3]
        p.design.points[3] = { ...q, r: lerp(q.r, q.r + 30, u), z: lerp(q.z, q.z - 25, u) }
      }),
    caption: () => 'Control points pull the curve',
  },
  {
    id: 'form.twist',
    view: 'form',
    at: (u) => waves((p) => (p.design.twist.degrees = Math.round(lerp(0, 180, u)))),
    camera: { spin: 25 },
    caption: (p) => `Twist ${p.design.twist.degrees}°`,
  },

  // Texture
  { id: 'texture.waves', view: 'form', project: waves(), camera: { spin: 60 }, caption: () => 'Waves' },
  {
    id: 'texture.verticalWaves',
    view: 'form',
    project: vase((p) => Object.assign(p.design.texture, { type: 'verticalWaves', amplitude: 4, count: 14, everyNLayers: 4 })),
    camera: { spin: 60 },
    caption: () => 'Vertical waves',
  },
  { id: 'texture.bubbles', view: 'form', project: bubbles(), camera: { spin: 60 }, caption: () => 'Bubbles' },
  {
    id: 'texture.alternative',
    view: 'form',
    project: vase((p) => {
      Object.assign(p.design.texture, { type: 'alternative', amplitude: 3, count: 18, everyNLayers: 3 })
      p.print.pointsPerRev = 360
    }),
    camera: { spin: 60 },
    caption: () => 'Alternative',
  },
  {
    id: 'texture.amplitude',
    view: 'form',
    at: (u) => waves((p) => (p.design.texture.amplitude = r1(lerp(0, 6, u)))),
    camera: { spin: 25 },
    caption: (p) => `Amplitude ${p.design.texture.amplitude.toFixed(1)} mm`,
  },
  {
    id: 'texture.count',
    view: 'form',
    at: (u) => waves((p) => (p.design.texture.count = Math.round(lerp(6, 24, u)))),
    camera: { spin: 25 },
    caption: (p) => `${p.design.texture.count} waves around`,
  },
  {
    id: 'texture.everyN',
    view: 'form',
    seconds: 4.5,
    steps: [2, 4, 8].map((n) => vase((p) => Object.assign(p.design.texture, { type: 'verticalWaves', amplitude: 4, count: 14, everyNLayers: n }))),
    camera: { spin: 25 },
    caption: (p) => `Flip every ${p.design.texture.everyNLayers} layers`,
  },
  {
    id: 'texture.bubbleSize',
    view: 'form',
    at: (u) =>
      bubbles((p) => {
        const s = Math.round(lerp(10, 34, u))
        p.design.texture.bubbleWidth = s
        p.design.texture.bubbleHeight = s
      }),
    camera: { spin: 25 },
    caption: (p) => `Bubbles ${p.design.texture.bubbleWidth} mm`,
  },

  // Attractors (on bubbles, seen from the side they sit on)
  {
    id: 'attractor.point',
    view: 'form',
    at: (u) => bubbles((p) => (p.design.texture.attractors = [point(p, { radius: Math.round(lerp(25, 75, u)) })])),
    camera: onFront,
    caption: () => 'Point attractor · grow',
  },
  {
    id: 'attractor.plane',
    view: 'form',
    at: (u) => bubbles((p) => (p.design.texture.attractors = [plane(p, lerp(-60, 60, u))])),
    camera: onFront,
    caption: () => 'Plane attractor · tilting',
  },
  {
    id: 'attractor.effect',
    view: 'form',
    steps: [
      bubbles((p) => (p.design.texture.attractors = [point(p, { radius: 80 })])),
      bubbles((p) => {
        p.design.texture.attractors = [point(p, { radius: 80, effect: 'fade' })]
        p.design.texture.attractorOutside = 100
      }),
    ],
    camera: onFront,
    caption: (p) => (p.design.texture.attractors[0].effect === 'grow' ? 'Grow' : 'Fade'),
  },
  {
    id: 'attractor.reach',
    view: 'form',
    at: (u) => bubbles((p) => (p.design.texture.attractors = [plane(p, 30, { radius: Math.round(lerp(8, 50, u)) })])),
    camera: onFront,
    caption: (p) => `Reach ${p.design.texture.attractors[0].radius} mm`,
  },
  {
    id: 'attractor.strength',
    view: 'form',
    at: (u) => bubbles((p) => (p.design.texture.attractors = [point(p, { radius: 60, strength: Math.round(lerp(0, 100, u)) })])),
    camera: onFront,
    caption: (p) => `Strength ${p.design.texture.attractors[0].strength}%`,
  },
  {
    id: 'attractor.outside',
    view: 'form',
    at: (u) =>
      bubbles((p) => {
        p.design.texture.attractors = [point(p, { radius: 55 })]
        p.design.texture.attractorOutside = Math.round(lerp(0, 100, u))
      }),
    camera: onFront,
    caption: (p) => `Away from attractors ${p.design.texture.attractorOutside}%`,
  },

  // Slice (close-ups of the printed bead near the foot)
  {
    id: 'slice.nozzle',
    view: 'preview',
    seconds: 4.5,
    steps: [4, 6, 8].map((n) => make((p) => Object.assign(p.print, nozzlePreset(n)))),
    camera: { el: 10, spin: 20, y: 0.16, size: 170 },
    caption: (p) => `${p.print.nozzle} mm nozzle · ${p.print.layerHeight} mm layers`,
  },
  {
    id: 'slice.layerHeight',
    view: 'preview',
    seconds: 4.5,
    steps: [2.5, 3.5, 5].map((h) => make((p) => (p.print.layerHeight = h))),
    camera: { el: 10, spin: 20, y: 0.16, size: 170 },
    caption: (p) => `Layer height ${p.print.layerHeight} mm`,
  },
  {
    id: 'slice.flow',
    view: 'preview',
    beadByFlow: true,
    seconds: 4.5,
    steps: [0.8, 1, 1.2].map((f) => make((p) => (p.print.flow = f))),
    camera: { el: 10, spin: 20, y: 0.16, size: 170 },
    caption: (p) => `Flow ${p.print.flow.toFixed(1)}×`,
  },

  // Base (a bowl, from above, so the floor shows)
  {
    id: 'base.layers',
    view: 'preview',
    seconds: 5,
    steps: [0, 1, 3, 5].map((n) => tulip((p) => (p.print.baseLayers = n))),
    camera: { el: 12, spin: 35, y: 0.1, size: 150 },
    caption: (p) => (p.print.baseLayers === 0 ? 'No base: open bottom' : `${p.print.baseLayers} base layer${p.print.baseLayers > 1 ? 's' : ''}`),
  },
  // Oversized vs fitted, as the printed bead: a tulip seen from low down, so the flange round the foot shows.
  {
    id: 'base.size',
    view: 'preview',
    seconds: 4,
    steps: (['oversized', 'fitted'] as const).map((m) =>
      tulip((p) => {
        p.print.baseMode = m
      }),
    ),
    camera: lowBase,
    caption: (p) => (p.print.baseMode === 'oversized' ? 'Oversized: trim back when leather-hard' : 'Fitted: the base stays under the wall'),
  },
  {
    id: 'base.margin',
    view: 'preview',
    seconds: 4.5,
    steps: [5, 20, 40].map((m) => tulip((p) => (p.print.baseMargin = m))),
    camera: lowBase,
    caption: (p) => `${p.print.baseMargin} mm past the wall`,
  },
  {
    id: 'base.pattern',
    view: 'toolpath',
    seconds: 4,
    steps: (['concentric', 'alternate'] as const).map((m) =>
      tulip((p) => {
        p.print.basePattern = m
        p.print.baseLayers = 2
      }),
    ),
    camera: topBase,
    maxZ: 12,
    caption: (p) => (p.print.basePattern === 'concentric' ? 'Rings' : 'Rings + lines'),
  },
  {
    id: 'base.lineWidth',
    view: 'toolpath',
    seconds: 4.5,
    steps: [5, 8, 12].map((w) => tulip((p) => ((p.print.baseSpacing = w), (p.print.baseLayers = 1)))),
    camera: topBase,
    maxZ: 8,
    caption: (p) => `Line width ${p.print.baseSpacing} mm`,
  },

  // ---- Advanced mode ----
  {
    id: 'form.weight',
    view: 'profile',
    highlight: 2,
    at: (u) => make((p) => (p.design.points[2] = { ...p.design.points[2], w: r1(lerp(0.3, 4, u)) })),
    caption: (p) => `Weight ${p.design.points[2].w.toFixed(1)}`,
  },
  {
    id: 'form.twistEasing',
    view: 'form',
    seconds: 6,
    steps: (['linear', 'easeIn', 'easeOut', 'easeInOut'] as const).map((e) => waves((p) => (p.design.twist = { degrees: 180, easing: e }))),
    camera: { spin: 20 },
    caption: (p) => `Build-up: ${{ linear: 'Even', easeIn: 'In', easeOut: 'Out', easeInOut: 'In-out' }[p.design.twist.easing]}`,
  },
  { id: 'texture.image', view: 'form', project: imageVase(), camera: { spin: 60 }, caption: () => 'Image texture' },
  {
    id: 'texture.imageFit',
    view: 'form',
    seconds: 4,
    steps: [imageVase(), imageVase((p) => Object.assign(p.design.texture, { imageFit: 'tile', imageScale: 60 }))],
    camera: { spin: 20 },
    caption: (p) => (p.design.texture.imageFit === 'wrap' ? 'Wrap' : 'Tile · 60 mm'),
  },
  {
    id: 'texture.imagePosition',
    view: 'form',
    at: (u) => imageVase((p) => (p.design.texture.imageY = Math.round(lerp(0, 50, u)))),
    camera: { spin: 0 },
    caption: (p) => `Vertical position ${p.design.texture.imageY}%`,
  },
  {
    id: 'texture.imageInvert',
    view: 'form',
    seconds: 4,
    steps: [imageVase(), imageVase((p) => (p.design.texture.imageInvert = true))],
    camera: { spin: 20 },
    caption: (p) => (p.design.texture.imageInvert ? 'Inverted' : 'Normal'),
  },
  {
    id: 'texture.startOffset',
    view: 'form',
    seconds: 4.5,
    steps: [0, 2, 4].map((o) =>
      vase((p) => Object.assign(p.design.texture, { type: 'verticalWaves', amplitude: 4, count: 14, everyNLayers: 6, startOffset: o })),
    ),
    camera: { spin: 0, el: 6 },
    caption: (p) => `Start offset ${p.design.texture.startOffset} layers`,
  },
  {
    id: 'texture.gradientStrength',
    view: 'form',
    at: (u) => waves((p) => Object.assign(p.design.texture, { amplitude: 5, gradientStrength: Math.round(lerp(0, 100, u)), gradientPeak: 0 })),
    camera: { spin: 25 },
    caption: (p) => `Gradient strength ${p.design.texture.gradientStrength}% · peak at the foot`,
  },
  {
    id: 'texture.gradientPeak',
    view: 'form',
    at: (u) => waves((p) => Object.assign(p.design.texture, { amplitude: 5, gradientStrength: 100, gradientPeak: Math.round(lerp(0, 100, u)) })),
    camera: { spin: 25 },
    caption: (p) => `Peak ${p.design.texture.gradientPeak}%`,
  },
  {
    id: 'texture.pointsPerRev',
    view: 'preview',
    seconds: 4.5,
    steps: [72, 120, 360].map((n) => waves((p) => ((p.design.texture.count = 28), (p.print.pointsPerRev = n)))),
    camera: { spin: 0, el: 25, y: 0.97, size: 120 },
    caption: (p) => `${p.print.pointsPerRev} points per revolution`,
  },
  {
    id: 'attractor.angle',
    view: 'form',
    at: (u) => bubbles((p) => (p.design.texture.attractors = [point(p, { radius: 55, angle: Math.round(lerp(-70, 70, u)) })])),
    camera: { az: 0, spin: 0, el: 10 },
    caption: (p) => `Around the vase ${p.design.texture.attractors[0].angle}°`,
  },
  {
    id: 'attractor.position',
    view: 'form',
    at: (u) =>
      bubbles((p) => {
        const lut = buildProfile(p.design.points, 300)
        const z = Math.round(lerp(0.25, 0.8, u) * lut.height)
        p.design.texture.attractors = [point(p, { radius: 45, z, x: radiusAt(lut, z) })]
      }),
    camera: { az: 0, spin: 0, el: 10 },
    caption: (p) => `Height ${p.design.texture.attractors[0].z} mm`,
  },
]

/** The welcome screen's overview: the whole process in five short scenes, played back to back. */
export const OVERVIEW_CHIPS = ['Shape', 'Texture', 'Slice', 'Base', 'Export']
const ov = waves((p) => (p.design.twist.degrees = 60))
export const OVERVIEW: ClipSpec[] = [
  {
    id: 'welcome.overview',
    view: 'profile',
    seconds: 2.6,
    highlight: 3,
    at: (u) =>
      vase((p) => {
        const q = p.design.points[3]
        p.design.points[3] = { ...q, r: lerp(q.r + 22, q.r, u) }
      }),
    caption: () => 'Drag points to shape the profile',
  },
  {
    id: 'welcome.overview',
    view: 'form',
    seconds: 3,
    at: (u) =>
      vase((p) => {
        Object.assign(p.design.texture, { type: 'waves', amplitude: r1(lerp(0, 4, u)), count: 14 })
        p.design.twist.degrees = Math.round(lerp(0, 60, u))
      }),
    camera: { spin: 40 },
    caption: () => 'Add texture and twist',
  },
  { id: 'welcome.overview', view: 'draw', seconds: 3, project: ov, camera: { el: 20, spin: 50 }, caption: () => 'Slice it into one continuous spiral' },
  {
    id: 'welcome.overview',
    view: 'toolpath',
    seconds: 2.4,
    project: tulip((p) => ((p.print.basePattern = 'alternate'), (p.print.baseLayers = 2))),
    camera: topBase,
    maxZ: 12,
    caption: () => 'A solid base to start on',
  },
  { id: 'welcome.overview', view: 'preview', seconds: 3, project: ov, camera: { el: 12, spin: 50 }, caption: () => 'Preview, then export G-code' },
]
