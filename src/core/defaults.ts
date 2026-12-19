import { sanitizeLoft } from './loft'
import type { Attractor, ControlPoint, Design, PrintSettings, Project, TextureImage, TextureSettings, TextureType, TwistEasing, TwistSettings } from './types'

// Start / end code copied from the lab's known-good WASP 40100 file (the lab's reference test file).
export const DEFAULT_START_GCODE = `; Start G-code for WASP 40100 Clay Printer with CFS
G21                  ; Set units to millimeters
G90                  ; Use absolute positioning for X, Y, and Z
M83                  ; Set extruder to relative mode
G92 X0 Y0 Z0 E0      ; Reset all axes positions to zero

; Homing axes
G28 X Y Z            ; Home all axes (only if your setup requires it)
G1 Z50 F5000; Raise Z to avoid scraping the print bed

; Prime extruder (initial small extrusion to get material flowing)
G1 E3 F600           ; Prime

; Prepare to start print
G1 E-2 F600          ; Retract slightly to relieve pressure
G1 Z1.5 F2500        ; Lower Z to start printing layer height`

export const DEFAULT_END_GCODE = `;End GCode
G91  ;relative positioning
G1 E-1 F300   ;retract the filament a bit
G1 Z+1 F9000 ;move Z up a bit and retract filament even more
M107  ;fan off
G28 X0 Y0  ;move X/Y to min endstops, so the head is out of the way
;M84                         ;steppers off
G90                         ;absolute positioning`

const p = (z: number, r: number, w = 1): ControlPoint => ({ z, r, w })

export const PRESETS: { id: string; label: string; points: ControlPoint[] }[] = [
  { id: 'vase', label: 'Vase', points: [p(0, 55), p(50, 80), p(120, 78), p(170, 45), p(210, 42), p(240, 58)] },
  { id: 'cylinder', label: 'Cylinder', points: [p(0, 60), p(100, 60), p(200, 60)] },
  { id: 'bowl', label: 'Bowl', points: [p(0, 45), p(20, 75), p(60, 100), p(100, 110)] },
  { id: 'bottle', label: 'Bottle', points: [p(0, 60), p(140, 66), p(190, 30), p(250, 22), p(280, 26)] },
  { id: 'tulip', label: 'Tulip', points: [p(0, 40), p(60, 70), p(140, 85), p(220, 60), p(260, 72)] },
]

export function defaultDesign(): Design {
  return {
    name: 'Untitled vase',
    printerId: 'wasp40100',
    source: 'revolve',
    section: null,
    mesh: null,
    loft: null,
    // First-run setup matches the lab's last good test print (Dec 2026): bottle, 13 % shrinkage, 8 mm nozzle.
    points: PRESETS.find((q) => q.id === 'bottle')!.points.map((q) => ({ ...q })),
    shrinkage: 13,
    texture: {
      type: 'none',
      amplitude: 3,
      count: 12,
      everyNLayers: 4,
      startOffset: 0,
      bubbleWidth: 10,
      bubbleHeight: 10,
      image: null,
      imageFit: 'wrap',
      imageScale: 100,
      imageX: 0,
      imageY: 0,
      imageRepeatX: true,
      imageRepeatY: true,
      imageInvert: false,
      gradientStrength: 0,
      gradientPeak: 50,
      attractors: [],
      attractorOutside: 0,
    },
    twist: { degrees: 0, easing: 'linear' },
  }
}

/** Extrusion constant, calibrated on the WASP 40100 (9 Dec 2026): 8 mm nozzle, 3.5 mm layers → ≈0.49 E/mm looked right. */
export const DEFAULT_K = 0.0175

/** A nozzle's starting settings. `extrusionK` is set only once that nozzle has its own measured k. */
export interface NozzlePreset {
  nozzle: number
  /** Test-printed on the lab's printer (the calibration kit, calibrate.html, produces rows for this table). */
  tested: boolean
  layerHeight: number
  firstLayerHeight: number
  feedrate: number
  flow: number
  baseSpacing: number
  baseFlow: number
  extrusionK?: number
}

/**
 * One preset per nozzle, applied when a nozzle is picked. Only 8 mm has been test-printed (Dec 2026); the others
 * scale its layer height (3.5 / 8 of the nozzle) and use the nozzle as the base line width. Replace a row with the
 * calibration kit's suggestion (Copy code) once that nozzle has been tested.
 */
export const NOZZLE_PRESETS: NozzlePreset[] = [
  { nozzle: 2, tested: false, layerHeight: 0.9, firstLayerHeight: 0.8, feedrate: 700, flow: 1, baseSpacing: 2, baseFlow: 1 },
  { nozzle: 3, tested: false, layerHeight: 1.3, firstLayerHeight: 1.2, feedrate: 700, flow: 1, baseSpacing: 3, baseFlow: 1 },
  { nozzle: 4, tested: false, layerHeight: 1.8, firstLayerHeight: 1.6, feedrate: 700, flow: 1, baseSpacing: 4, baseFlow: 1 },
  { nozzle: 5, tested: false, layerHeight: 2.2, firstLayerHeight: 2, feedrate: 700, flow: 1, baseSpacing: 5, baseFlow: 1 },
  { nozzle: 6, tested: false, layerHeight: 2.6, firstLayerHeight: 2.4, feedrate: 700, flow: 1, baseSpacing: 6, baseFlow: 1 },
  { nozzle: 8, tested: true, layerHeight: 3.5, firstLayerHeight: 3.2, feedrate: 700, flow: 1, baseSpacing: 8, baseFlow: 1 },
]

/** Default first layer: 40 % of the nozzle, to 0.1 mm. */
export function firstLayerFor(nozzle: number): number {
  return Math.round(nozzle * 4) / 10
}

export function nozzlePreset(n: number): Partial<PrintSettings> {
  const p = NOZZLE_PRESETS.find((q) => q.nozzle === n)
  if (!p) return { nozzle: n, baseSpacing: n, firstLayerHeight: firstLayerFor(n), tipDiameter: n + 4 }
  const { nozzle, layerHeight, firstLayerHeight, feedrate, flow, baseSpacing, baseFlow, extrusionK } = p
  // Once any nozzle has its own k, picking a nozzle sets k too (its own, or the default), so one nozzle's k never
  // carries over to another. Until then, picking a nozzle leaves k alone (it may hold a "Calibrate from a print" value).
  const perNozzleK = NOZZLE_PRESETS.some((q) => q.extrusionK)
  return { nozzle, layerHeight, firstLayerHeight, feedrate, flow, baseSpacing, baseFlow, tipDiameter: nozzle + 4, ...(perNozzleK ? { extrusionK: extrusionK ?? DEFAULT_K } : {}) }
}

export function defaultPrint(): PrintSettings {
  return {
    mode: 'spiral',
    nozzle: 8,
    layerHeight: 3.5,
    firstLayerHeight: firstLayerFor(8),
    feedrate: 700,
    travelFeedrate: 2500,
    flow: 1,
    // Calibrated on the WASP 40100 (9 Dec 2026): 8 mm nozzle, 3.5 mm layers → ≈0.49 E/mm looked right.
    extrusionK: DEFAULT_K,
    pointsPerRev: 200,
    baseLayers: 3,
    baseMode: 'oversized',
    baseMargin: 20,
    basePattern: 'alternate',
    baseSpacing: 8,
    baseFlow: 1,
    maxSlope: 15,
    minLayerPct: 25,
    maxLayerPct: 200,
    loftSpacing: 'fit',
    steadyFlow: true,
    minFeedPct: 50,
    maxFeedPct: 250,
    tipDiameter: 12,
    tipLength: 18,
    coneAngle: 45,
    bodyDiameter: 40,
    collisionAllowance: 1,
    originX: 0,
    originY: 0,
    startGcode: DEFAULT_START_GCODE,
    endGcode: DEFAULT_END_GCODE,
  }
}

export function defaultProject(): Project {
  return { design: defaultDesign(), print: defaultPrint() }
}

const num = (v: unknown, lo: number, hi: number, fallback: number, int = false) => {
  let n = typeof v === 'number' ? v : Number(v)
  if (!Number.isFinite(n)) n = fallback
  if (int) n = Math.round(n)
  return Math.min(Math.max(n, lo), hi)
}
const str = (v: unknown, fallback: string, max = 20000) => (typeof v === 'string' ? v.slice(0, max) : fallback)

/** Safe ranges for every setting, so typed values or edited files can't produce absurd toolpaths. */
/** The nozzle model, clamped so the tip is wider than the bore and the body at least as wide as the tip. */
function nozzleShape(p: Partial<PrintSettings>, nozzle: number) {
  const tipDiameter = num(p.tipDiameter, nozzle + 0.5, 80, Math.max(nozzle + 4, nozzle + 0.5))
  return {
    tipDiameter,
    tipLength: num(p.tipLength, 0, 150, 18),
    coneAngle: num(p.coneAngle, 5, 89, 45),
    bodyDiameter: num(p.bodyDiameter, tipDiameter, 250, Math.max(40, tipDiameter)),
  }
}

export function sanitizePrint(p: Partial<PrintSettings>): PrintSettings {
  const d = defaultPrint()
  return {
    mode: p.mode === 'layers' ? 'spiral' : 'spiral', // flat layers: coming soon
    nozzle: num(p.nozzle, 0.5, 20, d.nozzle),
    layerHeight: num(p.layerHeight, 0.2, 20, d.layerHeight),
    firstLayerHeight: num(p.firstLayerHeight, 0.3, 8, firstLayerFor(num(p.nozzle, 0.5, 20, d.nozzle))),
    feedrate: num(p.feedrate, 30, 20000, d.feedrate),
    travelFeedrate: num(p.travelFeedrate, 60, 30000, d.travelFeedrate),
    flow: num(p.flow, 0.1, 5, d.flow),
    extrusionK: num(p.extrusionK, 0.0001, 5, d.extrusionK),
    pointsPerRev: num(p.pointsPerRev, 12, 1440, d.pointsPerRev, true),
    baseLayers: num(p.baseLayers, 0, 20, d.baseLayers, true),
    baseMode: p.baseMode === 'fitted' ? 'fitted' : p.baseMode === 'oversized' ? 'oversized' : d.baseMode,
    baseMargin: num(p.baseMargin, 0, 100, d.baseMargin),
    basePattern: p.basePattern === 'alternate' ? 'alternate' : 'concentric',
    baseSpacing: num(p.baseSpacing, 0.5, 30, d.baseSpacing),
    baseFlow: num(p.baseFlow, 0.1, 5, d.baseFlow),
    maxSlope: num(p.maxSlope, 1, 80, d.maxSlope),
    minLayerPct: num(p.minLayerPct, 5, 95, d.minLayerPct),
    maxLayerPct: num(p.maxLayerPct, 105, 400, d.maxLayerPct),
    loftSpacing: p.loftSpacing === 'even' ? 'even' : 'fit',
    steadyFlow: typeof p.steadyFlow === 'boolean' ? p.steadyFlow : d.steadyFlow,
    minFeedPct: num(p.minFeedPct, 10, 100, d.minFeedPct),
    maxFeedPct: num(p.maxFeedPct, 100, 600, d.maxFeedPct),
    ...nozzleShape(p, num(p.nozzle, 0.5, 20, d.nozzle)),
    collisionAllowance: num(p.collisionAllowance, 0, 10, d.collisionAllowance),
    originX: num(p.originX, -1000, 1000, 0),
    originY: num(p.originY, -1000, 1000, 0),
    startGcode: str(p.startGcode, d.startGcode),
    endGcode: str(p.endGcode, d.endGcode),
  }
}

export function sanitizeTexture(t: Partial<TextureSettings>): TextureSettings {
  const d = defaultDesign().texture
  const types: TextureType[] = ['none', 'waves', 'verticalWaves', 'bubbles', 'alternative', 'image']
  const bool = (v: unknown, def: boolean) => (typeof v === 'boolean' ? v : def)
  return {
    type: types.includes(t.type as TextureType) ? (t.type as TextureType) : 'none',
    amplitude: num(t.amplitude, 0, 50, d.amplitude),
    count: num(t.count, 1, 200, d.count, true),
    everyNLayers: num(t.everyNLayers, 1, 200, d.everyNLayers, true),
    startOffset: num(t.startOffset, -1000, 1000, 0),
    bubbleWidth: num(t.bubbleWidth, 2, 500, d.bubbleWidth),
    bubbleHeight: num(t.bubbleHeight, 2, 500, d.bubbleHeight),
    image: sanitizeTextureImage(t.image),
    imageFit: t.imageFit === 'tile' ? 'tile' : 'wrap',
    imageScale: num(t.imageScale, 10, 400, d.imageScale),
    imageX: num(t.imageX, 0, 100, 0),
    imageY: num(t.imageY, 0, 100, 0),
    imageRepeatX: bool(t.imageRepeatX, d.imageRepeatX),
    imageRepeatY: bool(t.imageRepeatY, d.imageRepeatY),
    imageInvert: bool(t.imageInvert, d.imageInvert),
    gradientStrength: num(t.gradientStrength, 0, 100, 0),
    gradientPeak: num(t.gradientPeak, 0, 100, d.gradientPeak),
    attractors: (Array.isArray(t.attractors) ? t.attractors : [])
      .filter((a) => a && typeof a === 'object')
      .slice(0, MAX_ATTRACTORS)
      .map((a, i) => sanitizeAttractor(a, i)),
    attractorOutside: num(t.attractorOutside, 0, 100, d.attractorOutside),
  }
}

export const MAX_ATTRACTORS = 12

function sanitizeAttractor(a: Partial<Attractor>, i: number): Attractor {
  return {
    id: str(a.id, `a${i}`, 40),
    kind: a.kind === 'plane' ? 'plane' : 'point',
    x: num(a.x, -5000, 5000, 0),
    z: num(a.z, -5000, 5000, 0),
    x2: num(a.x2, -5000, 5000, 100),
    z2: num(a.z2, -5000, 5000, 0),
    angle: num(a.angle, -360, 360, 0),
    radius: num(a.radius, 1, 2000, 40),
    effect: a.effect === 'fade' ? 'fade' : 'grow',
    strength: num(a.strength, 0, 100, 100),
  }
}

export function sanitizeTwist(t: Partial<TwistSettings> | undefined): TwistSettings {
  const easings: TwistEasing[] = ['linear', 'easeIn', 'easeOut', 'easeInOut']
  return {
    degrees: num(t?.degrees, -720, 720, 0),
    easing: easings.includes(t?.easing as TwistEasing) ? (t!.easing as TwistEasing) : 'linear',
  }
}

/** Keep a texture picture only if it is well formed: sensible size and exactly w × h bytes of data. */
function sanitizeTextureImage(im: unknown): TextureImage | null {
  if (!im || typeof im !== 'object') return null
  const m = im as Partial<TextureImage>
  if (!Number.isInteger(m.w) || !Number.isInteger(m.h) || m.w! < 2 || m.h! < 2 || m.w! > 1024 || m.h! > 1024) return null
  if (typeof m.data !== 'string' || !/^[A-Za-z0-9+/]*={0,2}$/.test(m.data)) return null
  const pad = m.data.endsWith('==') ? 2 : m.data.endsWith('=') ? 1 : 0
  if ((m.data.length * 3) / 4 - pad !== m.w! * m.h!) return null
  return { name: str(m.name, 'image', 200), w: m.w!, h: m.h!, data: m.data }
}

/** Fill any missing fields (older saved files) from defaults and clamp everything to safe ranges. */
export function normalizeProject(raw: unknown): Project {
  const d = defaultProject()
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Project>
  const rd = (r.design && typeof r.design === 'object' ? r.design : {}) as Partial<Design>
  const design: Design = { ...d.design, ...rd }
  design.name = str(rd.name, d.design.name, 200)
  design.printerId = str(rd.printerId, d.design.printerId, 50)
  design.shrinkage = num(rd.shrinkage, 0, 40, d.design.shrinkage)
  design.texture = sanitizeTexture({ ...d.design.texture, ...(rd.texture ?? {}) })
  design.twist = sanitizeTwist(rd.twist && typeof rd.twist === 'object' ? rd.twist : undefined)
  const pts = Array.isArray(rd.points) ? rd.points.filter((q) => q && typeof q === 'object') : []
  design.points = (pts.length >= 2 ? pts : d.design.points)
    .slice(0, 100)
    .map((q, i) => ({ z: i === 0 ? 0 : num(q.z, 0, 5000, 0), r: num(q.r, 0.5, 5000, 1), w: num(q.w, 0.05, 20, 1) }))
  if (!['revolve', 'section', 'mesh', 'loft'].includes(design.source)) design.source = 'revolve'
  design.loft = sanitizeLoft(rd.loft)
  const sec = design.section
  if (sec && (!Array.isArray(sec.radii) || sec.radii.length < 8 || sec.radii.length > 4096 || !sec.radii.every((v) => Number.isFinite(v) && v >= 0)))
    design.section = null
  const m = design.mesh
  if (
    m &&
    (typeof m.radii !== 'string' ||
      !(m.height > 0 && m.height < 10000) ||
      !Number.isInteger(m.thetaSteps) ||
      !Number.isInteger(m.zSteps) ||
      m.thetaSteps < 8 ||
      m.zSteps < 1 ||
      // base64 length must match (zSteps + 1) × thetaSteps float32 values
      Math.floor((m.radii.length * 3) / 4 / 4) < (m.zSteps + 1) * m.thetaSteps)
  )
    design.mesh = null
  if (design.mesh && design.mesh.scaleR !== undefined) design.mesh.scaleR = num(design.mesh.scaleR, 0.05, 20, 1)
  if (design.source === 'section' && !design.section) design.source = 'revolve'
  if (design.source === 'mesh' && !design.mesh) design.source = 'revolve'
  if (design.source === 'loft' && !design.loft) design.source = 'revolve'
  const rp = (r.print && typeof r.print === 'object' ? r.print : {}) as Partial<PrintSettings>
  const print = sanitizePrint({ ...d.print, ...rp })
  // v0.2 default k (0.05) over-extruded ×2 on the real printer: move untouched values to the calibrated default.
  if (rp.extrusionK === 0.05) print.extrusionK = d.print.extrusionK
  // v0.5 default base flow (0.5) under-filled the base on the real printer: move untouched values to 1.0.
  if (rp.baseFlow === 0.5) print.baseFlow = 1
  // Saves from before the first-layer setting: 40 % of their own nozzle.
  if (rp.firstLayerHeight === undefined) print.firstLayerHeight = firstLayerFor(print.nozzle)
  return { design, print }
}
