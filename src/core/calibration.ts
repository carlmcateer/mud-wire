import { DEFAULT_K, firstLayerFor, NOZZLE_PRESETS, type NozzlePreset } from './defaults'
import { getPrinter } from './printers'
import { Builder, MoveKind, packToolpath, type Toolpath } from './toolpath'
import type { PrintSettings, Warning } from './types'

/**
 * The calibration kit's test prints (calibrate.html), as ordinary Toolpaths so generateGcode, the views and the stats
 * work on them unchanged, plus the results log and the nozzle preset it suggests.
 *
 * - Tower: a cylinder whose bands step through flow or feed values; pick the best band.
 * - Line matrix: one layer of lines on the bed, rows = feed, columns = flow; pick the best line.
 * - Distance: a strip of known length at flow 1; weigh the clay to measure k.
 */

const LIFT = 5 // mm, clearance for travels over wet clay

/** The settings a test is printed with: the nozzle's print settings and the printer. */
export interface CalibSetup {
  printerId: string
  print: PrintSettings
}

/** One band of a tower or one line of a matrix, for the result sheet. */
export interface CalibItem {
  /** 1-based label, as printed on the result sheet: "Band 3", "B2". */
  label: string
  flow: number
  feed: number
  /** Tower bands: height range, mm. */
  z0?: number
  z1?: number
}

export interface CalibTest {
  tp: Toolpath
  items: CalibItem[]
}

/** from, from + step, … up to `to` (inclusive, within rounding), at most 30 values. */
export function steps(from: number, to: number, step: number): number[] {
  const s = Math.abs(step) || 1
  const dir = to >= from ? 1 : -1
  const n = Math.min(29, Math.floor(Math.abs(to - from) / s + 1e-6))
  return Array.from({ length: n + 1 }, (_, i) => Math.round((from + dir * i * s) * 1000) / 1000)
}

function finish(b: Builder, setup: CalibSetup, warnings: Warning[], labels: { at: number; text: string }[], wallFrom = 0): Toolpath {
  const { print } = setup
  const printer = getPrinter(setup.printerId)
  const pk = packToolpath(b, print, wallFrom)
  let height = 0
  for (let i = 0; i < pk.count; i++) if (pk.kind[i] !== MoveKind.Travel) height = Math.max(height, pk.pos[i * 3 + 2])
  const reach = pk.maxR + Math.hypot(print.originX, print.originY) + print.nozzle / 2
  if (reach > printer.diameter / 2) warnings.push({ level: 'error', text: `The test reaches ${(reach * 2).toFixed(0)} mm across — the bed is Ø${printer.diameter} mm.` })
  if (print.layerHeight > print.nozzle) warnings.push({ level: 'warn', text: 'Layer height is larger than the nozzle diameter.' })
  return {
    count: pk.count,
    pos: pk.pos,
    e: pk.e,
    feed: pk.feed,
    kind: pk.kind,
    time: pk.time,
    warnings,
    labels,
    stats: {
      height,
      maxDiameter: pk.maxR * 2,
      baseDiameter: 0,
      revolutions: 0,
      baseLayers: 0,
      printLength: pk.printLength,
      totalE: pk.totalE,
      time: pk.t,
      // E / k is the clay pushed, whatever flow each band used.
      volume: pk.totalE / Math.max(print.extrusionK, 1e-9) / 1000,
    },
  }
}

// --- Tower --------------------------------------------------------------------------------------------------------

export interface TowerParams {
  variable: 'flow' | 'feed'
  from: number
  to: number
  step: number
  layersPerBand: number
  /** Cylinder diameter, mm. */
  diameter: number
}

export const defaultTowerDiameter = (nozzle: number) => Math.max(60, Math.round(nozzle * 8))

export function towerParams(variable: 'flow' | 'feed', nozzle: number): TowerParams {
  return variable === 'flow'
    ? { variable, from: 0.8, to: 1.2, step: 0.05, layersPerBand: 4, diameter: defaultTowerDiameter(nozzle) }
    : { variable, from: 400, to: 1200, step: 200, layersPerBand: 4, diameter: defaultTowerDiameter(nozzle) }
}

/**
 * A solid disc of rings on the bed, then one continuous spiral cylinder. Band j uses the j-th flow (or feed) value;
 * a small outward bump at angle 0 on the first lap of every band after the first marks where it starts.
 */
export function towerToolpath(setup: CalibSetup, tp: TowerParams): CalibTest {
  const { print } = setup
  const values = steps(tp.from, tp.to, tp.step)
  const h = Math.max(print.layerHeight, 0.1)
  const f = Math.min(Math.max(print.firstLayerHeight, 0.1), h * 2)
  const n = print.nozzle
  const R = Math.max(tp.diameter / 2, n * 2)
  const ox = print.originX
  const oy = print.originY
  const lpb = Math.max(1, Math.round(tp.layersPerBand))
  const b = new Builder()
  const labels: { at: number; text: string }[] = []
  const warnings: Warning[] = []
  const flowOf = (v: number) => (tp.variable === 'flow' ? v : print.flow)
  const feedOf = (v: number) => (tp.variable === 'feed' ? v : print.feedrate)

  // Base: rings from the centre out to the wall, at the first layer height.
  const baseE = print.extrusionK * f * n * print.flow * print.baseFlow
  const N = Math.max(48, Math.min(360, Math.round((2 * Math.PI * R) / Math.max(n * 0.75, 1))))
  const rings: number[] = []
  for (let r = R; r > n * 0.6; r -= Math.max(print.baseSpacing, n * 0.5)) rings.unshift(r)
  b.push(ox + (rings[0] ?? R), oy, f + LIFT, 0, print.travelFeedrate, MoveKind.Travel)
  b.push(ox + (rings[0] ?? R), oy, f, 0, print.travelFeedrate, MoveKind.Travel)
  labels.push({ at: 1, text: `Base: ${rings.length} rings at ${f} mm` })
  let prev: [number, number] = [ox + (rings[0] ?? R), oy]
  rings.forEach((r, ri) => {
    if (ri > 0) {
      b.push(ox + r, oy, f, Math.hypot(ox + r - prev[0], oy - prev[1]) * baseE, print.feedrate, MoveKind.Base)
      prev = [ox + r, oy]
    }
    for (let i = 1; i <= N; i++) {
      const a = (i / N) * Math.PI * 2
      const x = ox + r * Math.cos(a)
      const y = oy + r * Math.sin(a)
      b.push(x, y, f, Math.hypot(x - prev[0], y - prev[1]) * baseE, print.feedrate, MoveKind.Base)
      prev = [x, y]
    }
  })

  // Wall: one spiral climbing a layer per lap, starting on the base's outer edge.
  const wallFrom = b.count
  const laps = values.length * lpb
  const items: CalibItem[] = []
  let z = f
  for (let lap = 0; lap < laps; lap++) {
    const band = Math.floor(lap / lpb)
    const v = values[band]
    const ePerMm = print.extrusionK * h * n * flowOf(v)
    if (lap % lpb === 0) {
      labels.push({ at: b.count, text: `Band ${band + 1}: ${tp.variable} ${v}` })
      items.push({ label: `Band ${band + 1}`, flow: flowOf(v), feed: feedOf(v), z0: f + lap * h, z1: f + (lap + lpb) * h })
    }
    const marker = band > 0 && lap % lpb === 0
    for (let i = 1; i <= N; i++) {
      const u = i / N
      const a = u * Math.PI * 2
      // A bump of about one nozzle width, over the first 12° of the lap.
      const bump = marker && u < 12 / 360 ? Math.sin((u / (12 / 360)) * Math.PI) * n * 0.9 : 0
      const r = R + bump
      z = f + (lap + u) * h
      const x = ox + r * Math.cos(a)
      const y = oy + r * Math.sin(a)
      b.push(x, y, z, Math.hypot(x - prev[0], y - prev[1], h / N) * ePerMm, feedOf(v), MoveKind.Wall)
      prev = [x, y]
    }
  }
  const [lx, ly] = prev
  b.push(lx, ly, z + LIFT, 0, print.travelFeedrate, MoveKind.Travel)
  if (R < n * 4) warnings.push({ level: 'warn', text: 'The tower is very narrow for this nozzle.' })
  return { tp: finish(b, setup, warnings, labels, wallFrom), items }
}

// --- Line matrix --------------------------------------------------------------------------------------------------

export interface MatrixParams {
  feeds: number[]
  flows: number[]
  /** Line length, mm. */
  length: number
  /** Gap between neighbouring lines, mm. */
  gap: number
}

export function matrixParams(nozzle: number): MatrixParams {
  return { feeds: [500, 700, 900], flows: [0.9, 1, 1.1, 1.2], length: 70, gap: Math.max(15, nozzle * 3) }
}

/**
 * One layer of straight lines at the layer height, rows = feeds (front to back), columns = flows (left to right),
 * each printed left to right with a lifted travel between. The first line (A1, front left) starts with a short tail
 * towards the front, so the grid's orientation can be read from the clay.
 */
export function lineMatrixToolpath(setup: CalibSetup, mp: MatrixParams): CalibTest {
  const { print } = setup
  const h = Math.max(print.layerHeight, 0.1)
  const n = print.nozzle
  const feeds = mp.feeds.slice(0, 12)
  const flows = mp.flows.slice(0, 12)
  const L = Math.max(10, mp.length)
  const gx = Math.max(mp.gap, n * 2)
  const gy = Math.max(mp.gap, n * 2)
  const W = flows.length * L + (flows.length - 1) * gx
  const D = (feeds.length - 1) * gy
  const ox = print.originX - W / 2
  const oy = print.originY - D / 2
  const b = new Builder()
  const labels: { at: number; text: string }[] = []
  const items: CalibItem[] = []
  const tail = Math.min(12, gy / 2)
  let first = true
  feeds.forEach((feed, r) => {
    flows.forEach((flow, c) => {
      const x0 = ox + c * (L + gx)
      const y = oy + r * gy
      const label = `${String.fromCharCode(65 + r)}${c + 1}`
      items.push({ label, flow, feed })
      const ePerMm = print.extrusionK * h * n * flow
      const sy = first ? y - tail : y
      b.push(x0, sy, h + LIFT, 0, print.travelFeedrate, MoveKind.Travel)
      b.push(x0, sy, h, 0, print.travelFeedrate, MoveKind.Travel)
      labels.push({ at: b.count, text: `Line ${label}: feed ${feed}, flow ${flow}` })
      if (first) b.push(x0, y, h, tail * ePerMm, feed, MoveKind.Wall)
      b.push(x0 + L, y, h, L * ePerMm, feed, MoveKind.Wall)
      b.push(x0 + L, y, h + LIFT, 0, print.travelFeedrate, MoveKind.Travel)
      first = false
    })
  })
  return { tp: finish(b, setup, [], labels), items }
}

// --- Extruder distance --------------------------------------------------------------------------------------------

export interface DistanceParams {
  /** Length of each pass, mm. */
  length: number
  passes: number
  /** Clay density, g/cm³ (for the expected mass). */
  density: number
}

export const distanceParams = (): DistanceParams => ({ length: 300, passes: 8, density: 1.9 })

/** A zig-zag strip of known length at flow 1 and the layer height, joined at the ends. Weigh it to measure k. */
export function distanceToolpath(setup: CalibSetup, dp: DistanceParams): CalibTest {
  const { print } = setup
  const h = Math.max(print.layerHeight, 0.1)
  const n = print.nozzle
  const L = Math.max(20, dp.length)
  const P = Math.max(1, Math.min(40, Math.round(dp.passes)))
  const gap = n * 2.5 // beads apart, so the strip lifts off in one piece
  const ePerMm = print.extrusionK * h * n
  const x0 = print.originX - L / 2
  const y0 = print.originY - ((P - 1) * gap) / 2
  const b = new Builder()
  b.push(x0, y0, h + LIFT, 0, print.travelFeedrate, MoveKind.Travel)
  b.push(x0, y0, h, 0, print.travelFeedrate, MoveKind.Travel)
  const labels = [{ at: 2, text: `Distance test: ${P} passes of ${L} mm at flow 1, k ${print.extrusionK}` }]
  let x = x0
  let y = y0
  for (let p = 0; p < P; p++) {
    const nx = p % 2 === 0 ? x0 + L : x0
    b.push(nx, y, h, L * ePerMm, print.feedrate, MoveKind.Wall)
    x = nx
    if (p < P - 1) {
      y += gap
      b.push(x, y, h, gap * ePerMm, print.feedrate, MoveKind.Wall)
    }
  }
  b.push(x, y, h + LIFT, 0, print.travelFeedrate, MoveKind.Travel)
  return { tp: finish(b, setup, [], labels), items: [] }
}

/** The k that would have pushed `massG` grams of clay for `totalE`: E per mm³ of clay. */
export function kFromMass(totalE: number, massG: number, density: number): number {
  const mm3 = (massG / Math.max(density, 0.1)) * 1000
  return mm3 > 0 ? totalE / mm3 : NaN
}

/** The clay mass `totalE` should give at k. */
export function expectedMass(totalE: number, k: number, density: number): number {
  return (totalE / Math.max(k, 1e-9) / 1000) * density
}

// --- Results log and preset suggestion ----------------------------------------------------------------------------

export type CalibTestKind = 'flowTower' | 'feedTower' | 'matrix' | 'distance'

export interface LogEntry {
  id: string
  /** ISO date-time. */
  date: string
  test: CalibTestKind
  nozzle: number
  layerHeight: number
  /** The settings the test was printed with. */
  kUsed: number
  flowUsed: number
  feedUsed: number
  /** What the print showed: the best flow and/or feed (towers and matrix), or the measured k (distance). */
  flow?: number
  feed?: number
  k?: number
  /** Distance test: the weighed mass and the density used. */
  massG?: number
  density?: number
  clay: string
  notes: string
}

const num = (v: unknown, lo: number, hi: number): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : undefined)
const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '')
const KINDS: CalibTestKind[] = ['flowTower', 'feedTower', 'matrix', 'distance']

/** A log loaded from storage or a file: drop anything malformed. */
export function sanitizeLog(raw: unknown): LogEntry[] {
  if (!Array.isArray(raw)) return []
  const out: LogEntry[] = []
  for (const r of raw.slice(0, 2000)) {
    if (!r || typeof r !== 'object') continue
    const o = r as Record<string, unknown>
    const test = KINDS.find((k) => k === o.test)
    const nozzle = num(o.nozzle, 0.5, 30)
    const layerHeight = num(o.layerHeight, 0.1, 30)
    const kUsed = num(o.kUsed, 0.0001, 1)
    if (!test || !nozzle || !layerHeight || !kUsed || Number.isNaN(Date.parse(String(o.date)))) continue
    out.push({
      id: str(o.id, 40) || Math.random().toString(36).slice(2),
      date: String(o.date),
      test,
      nozzle,
      layerHeight,
      kUsed,
      flowUsed: num(o.flowUsed, 0.05, 5) ?? 1,
      feedUsed: num(o.feedUsed, 1, 20000) ?? 700,
      flow: num(o.flow, 0.05, 5),
      feed: num(o.feed, 1, 20000),
      k: num(o.k, 0.0001, 1),
      massG: num(o.massG, 0, 100000),
      density: num(o.density, 0.1, 10),
      clay: str(o.clay, 80),
      notes: str(o.notes, 1000),
    })
  }
  return out
}

export interface PresetSuggestion {
  row: NozzlePreset
  /** Which log entries each value came from (for the page to explain). */
  from: { flow?: LogEntry; feed?: LogEntry; k?: LogEntry; layer?: LogEntry }
}

const r2 = (v: number) => Math.round(v * 100) / 100
const r4 = (v: number) => Math.round(v * 10000) / 10000

/**
 * A NOZZLE_PRESETS row from the newest results for a nozzle: k from the newest distance test; flow from the newest
 * tower or matrix, converted to that k (the clay pushed, k × flow, is what the print judged); feed from the newest
 * feed tower or matrix; layer height from the newest entry. Null with no results.
 */
export function suggestPreset(nozzle: number, log: LogEntry[]): PresetSuggestion | null {
  const mine = log.filter((e) => e.nozzle === nozzle).sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
  if (!mine.length) return null
  const current = NOZZLE_PRESETS.find((q) => q.nozzle === nozzle)
  const kEntry = mine.find((e) => e.test === 'distance' && e.k)
  const flowEntry = mine.find((e) => (e.test === 'flowTower' || e.test === 'matrix') && e.flow)
  const feedEntry = mine.find((e) => (e.test === 'feedTower' || e.test === 'matrix') && e.feed)
  const layer = mine[0]
  const k = kEntry?.k ?? current?.extrusionK ?? DEFAULT_K
  const flow = flowEntry ? r2((flowEntry.kUsed * flowEntry.flow!) / k) : (current?.flow ?? 1)
  const row: NozzlePreset = {
    nozzle,
    tested: true,
    layerHeight: layer.layerHeight,
    firstLayerHeight: current?.firstLayerHeight ?? firstLayerFor(nozzle),
    feedrate: feedEntry?.feed ?? current?.feedrate ?? 700,
    flow,
    baseSpacing: current?.baseSpacing ?? nozzle,
    baseFlow: current?.baseFlow ?? 1,
    ...(kEntry ? { extrusionK: r4(k) } : current?.extrusionK ? { extrusionK: current.extrusionK } : {}),
  }
  return { row, from: { flow: flowEntry, feed: feedEntry, k: kEntry, layer } }
}

/** The row as TypeScript, to paste over that nozzle's row in NOZZLE_PRESETS (src/core/defaults.ts). */
export function presetCode(row: NozzlePreset): string {
  const k = row.extrusionK ? `, extrusionK: ${row.extrusionK}` : ''
  return `  { nozzle: ${row.nozzle}, tested: ${row.tested}, layerHeight: ${row.layerHeight}, firstLayerHeight: ${row.firstLayerHeight}, feedrate: ${row.feedrate}, flow: ${row.flow}, baseSpacing: ${row.baseSpacing}, baseFlow: ${row.baseFlow}${k} },`
}
