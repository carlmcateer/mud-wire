import { PRESETS, defaultProject, nozzlePreset } from '../core/defaults'
import { buildProfile, radiusAt } from '../core/profile'
import type { Attractor, Project } from '../core/types'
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
    view: 'toolpath',
    seconds: 5,
    steps: [0, 1, 3, 5].map((n) =>
      make((p) => {
        p.design.points = preset('bowl')
        p.print.baseLayers = n
      }),
    ),
    camera: { el: 55, spin: 30, y: 0.2 },
    caption: (p) => `${p.print.baseLayers} base layers`,
  },
  {
    id: 'base.size',
    view: 'toolpath',
    seconds: 4,
    steps: (['oversized', 'fitted'] as const).map((m) =>
      make((p) => {
        p.design.points = preset('bowl')
        p.print.baseMode = m
      }),
    ),
    camera: { el: 55, spin: 30, y: 0.2 },
    caption: (p) => (p.print.baseMode === 'oversized' ? 'Oversized: trim back later' : 'Fitted: under the wall'),
  },
]
