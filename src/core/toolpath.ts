import { getPrinter } from './printers'
import { makeSurface, type Surface } from './surface'
import { textureFeaturesAround, textureMaxOffset } from './textures'
import { sectionRadius } from './outline'
import { findCollisions, type Collisions } from './collision'
import type { PrintSettings, Project, Warning } from './types'

export const MoveKind = { Travel: 0, Base: 1, Wall: 2 } as const
export type MoveKind = (typeof MoveKind)[keyof typeof MoveKind]

export interface ToolpathStats {
  height: number
  maxDiameter: number
  /** Widest point of the base (0 when there is none), mm. */
  baseDiameter: number
  revolutions: number
  baseLayers: number
  /** Printing path length, mm. */
  printLength: number
  /** Total E (relative extrusion summed). */
  totalE: number
  /** Estimated print time, seconds. */
  time: number
  /** Approximate clay bead volume, cm³. */
  volume: number
  /** Non-planar loft only: thinnest and thickest layer, the limits and where the extremes are, all mm. */
  layers?: LayerRange
  /** Non-planar loft only: slowest and fastest wall feed, mm/min (they differ with steady clay flow). */
  loftFeed?: { min: number; max: number }
}

export interface LayerRange {
  /** Thinnest and thickest layer, mm. */
  min: number
  max: number
  /** Limits from the print settings (minLayerPct, maxLayerPct of the layer height), mm. */
  lo: number
  hi: number
  /** Heights of the thinnest and thickest layer, mm. */
  minZ: number
  maxZ: number
  /** The set layer height and the nozzle diameter, mm. */
  layer: number
  nozzle: number
}

/** How bad a layer range is: warn outside the limits; error below half the min limit or thicker than the nozzle. */
export function layerLevel(r: LayerRange): { thin: 'ok' | 'warn' | 'error'; thick: 'ok' | 'warn' | 'error' } {
  return {
    thin: r.min < r.lo / 2 ? 'error' : r.min < r.lo ? 'warn' : 'ok',
    thick: r.max > r.nozzle ? 'error' : r.max > r.hi ? 'warn' : 'ok',
  }
}

/**
 * A toolpath as flat arrays. Point i is the target of move i; move 0 is the travel to the start.
 */
export interface Toolpath {
  count: number
  pos: Float32Array // x, y, z per point (bed coordinates, mm)
  e: Float32Array // relative E of the move ending at point i
  feed: Float32Array // mm/min
  kind: Uint8Array
  /** Cumulative time (s) at the end of move i. */
  time: Float32Array
  stats: ToolpathStats
  warnings: Warning[]
  /** Comments written into the G-code before move `at` (the calibration tests name their bands and lines). */
  labels?: { at: number; text: string }[]
  /** Where the nozzle sinks into clay laid earlier (vase toolpaths only). */
  collisions?: Collisions
}

const MAX_WALL_POINTS = 1_200_000
const MAX_BASE_POINTS = 400_000

/** Collects moves as plain arrays; `packToolpath` turns them into a Toolpath's typed arrays. */
export class Builder {
  pos: number[] = []
  e: number[] = []
  feed: number[] = []
  kind: number[] = []
  push(x: number, y: number, z: number, e: number, f: number, k: MoveKind) {
    this.pos.push(x, y, z)
    this.e.push(e)
    this.feed.push(f)
    this.kind.push(k)
  }
  last(): [number, number, number] {
    const n = this.pos.length
    return [this.pos[n - 3], this.pos[n - 2], this.pos[n - 1]]
  }
  get count() {
    return this.e.length
  }
}

/**
 * The typed arrays, times and totals of a finished move list. `wallFrom` is the first wall move (for the vase's own
 * widest point); radii are measured from the print origin.
 */
export function packToolpath(b: Builder, print: Pick<PrintSettings, 'originX' | 'originY' | 'extrusionK' | 'flow'>, wallFrom = 0) {
  const ox = print.originX
  const oy = print.originY
  const count = b.count
  const pos = new Float32Array(b.pos)
  const e = new Float32Array(b.e)
  const feed = new Float32Array(b.feed)
  const kind = new Uint8Array(b.kind)
  const time = new Float32Array(count)
  let t = 0
  let printLength = 0
  let totalE = 0
  let maxR = 0 // widest point of everything printed (for the bed check)
  let wallR = 0 // widest point of the wall itself (for the stats)
  for (let i = 0; i < count; i++) {
    const x = pos[i * 3] - ox
    const y = pos[i * 3 + 1] - oy
    const rr = Math.hypot(x, y)
    maxR = Math.max(maxR, rr)
    if (i >= wallFrom) wallR = Math.max(wallR, rr)
    if (i > 0) {
      const len = Math.hypot(pos[i * 3] - pos[i * 3 - 3], pos[i * 3 + 1] - pos[i * 3 - 2], pos[i * 3 + 2] - pos[i * 3 - 1])
      t += (len / Math.max(feed[i], 1)) * 60
      if (kind[i] !== MoveKind.Travel) printLength += len
    }
    totalE += e[i]
    time[i] = t
  }
  const volume = totalE / Math.max(print.extrusionK * print.flow, 1e-9) / 1000
  return { count, pos, e, feed, kind, time, t, printLength, totalE, maxR, wallR, volume }
}

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)) // ≈137.5°, spreads ring seams between layer pairs
const LIFT = 5 // mm, clearance for travels over wet clay

type P2 = [number, number]
/** A base ring shape: f ∈ (0, 1] from the centre to the outer edge, θ the angle; returns a radius, mm. */
export type RingShape = (f: number, theta: number) => number

const smoothstep = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))

/**
 * Tween from a centre circle to the outer edge (like Rhino's Tween2Curves): the form is scaled with f,
 * and the surface texture fades in gradually, from none on the inner fifth of the rings to all of it on the edge.
 */
export function tweenShape(smooth: (theta: number) => number, tex: (theta: number) => number): RingShape {
  return (f, theta) => Math.max(0, f * smooth(theta) + smoothstep((f - 0.2) / 0.8) * tex(theta))
}

/**
 * One base layer as concentric closed rings joined by short bridges, centre → out.
 * Ring j of n is shape(j / n): the innermost ring is a small circle and ring n is exactly the outer edge.
 * `stagger` uses half-step rings (0.5, 1.5, …, n − 0.5, then n) so beads nest in the grooves of the layer below.
 */
export function baseRings(shape: RingShape, n: number, s: number, seam: number, stagger: boolean, pointsFor: (r: number) => number): P2[] {
  const steps: number[] = []
  for (let j = 1; j <= n; j++) steps.push(stagger ? j - 0.5 : j)
  if (stagger) steps.push(n)
  // Each ring starts a little before the next one out, so the bridges fan out diagonally instead of lining up
  // into one radial seam. The outer ring starts (and ends) exactly at `seam`.
  const starts = new Array<number>(steps.length)
  starts[steps.length - 1] = seam
  for (let i = steps.length - 2; i >= 0; i--) starts[i] = starts[i + 1] - (0.6 * s) / Math.max(shape(steps[i] / n, starts[i + 1]), s)
  const pts: P2[] = [[0, 0]]
  steps.forEach((jj, i) => {
    const f = jj / n
    const count = pointsFor(shape(f, starts[i]))
    for (let k = 0; k <= count; k++) {
      const theta = starts[i] + (k / count) * Math.PI * 2
      const r = shape(f, theta)
      const p: P2 = [r * Math.cos(theta), r * Math.sin(theta)]
      const prev = pts[pts.length - 1]
      if (Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 0.2 || k === count) pts.push(p)
    }
  })
  return pts
}

/** A closed loop on `outer`, starting and ending at angle `seam`. */
function perimeter(outer: (theta: number) => number, seam: number, count: number): P2[] {
  const pts: P2[] = []
  for (let k = 0; k <= count; k++) {
    const t = seam + (k / count) * Math.PI * 2
    const r = outer(t)
    pts.push([r * Math.cos(t), r * Math.sin(t)])
  }
  return pts
}

type Cross = { u: number; v: number; edge: number }
type Seg = { a: Cross; b: Cross; line: number; done: boolean }

/** Scan lines ≤ s apart at `angle`, clipped to the polygon `inner` (bed frame). */
function scanLines(inner: P2[], s: number, angle: number) {
  const FN = inner.length
  const ca = Math.cos(angle)
  const sa = Math.sin(angle)
  const poly: P2[] = inner.map(([x, y]) => [x * ca + y * sa, -x * sa + y * ca])
  let vmin = Infinity
  let vmax = -Infinity
  for (const [, v] of poly) {
    vmin = Math.min(vmin, v)
    vmax = Math.max(vmax, v)
  }
  const segs: Seg[] = []
  const m = Math.max(1, Math.ceil((vmax - vmin) / s))
  const step = (vmax - vmin) / m
  for (let k = 0; k < m; k++) {
    const v = vmin + step * (k + 0.5)
    const xs: Cross[] = []
    for (let i = 0; i < FN; i++) {
      const [u0, v0] = poly[i]
      const [u1, v1] = poly[(i + 1) % FN]
      if (v0 <= v === v1 <= v) continue
      const t = (v - v0) / (v1 - v0)
      xs.push({ u: u0 + t * (u1 - u0), v, edge: i })
    }
    xs.sort((p, q) => p.u - q.u)
    for (let i = 0; i + 1 < xs.length; i += 2) segs.push({ a: xs[i], b: xs[i + 1], line: k, done: false })
  }
  const toXY = ([u, v]: P2): P2 => [u * ca - v * sa, u * sa + v * ca]
  return { poly, segs, m, toXY }
}

/**
 * A line base layer: one perimeter loop on the outer edge, plus parallel lines (≤ s apart) inside it,
 * joined back and forth along the edge. Returns pieces; between pieces the nozzle bridges or lifts.
 * perimeterFirst: the loop starts at `from`'s angle and the lines follow; otherwise the lines start nearest `from`
 * and the loop comes last. The line direction is chosen so the lines start right next to where the nozzle is.
 */
export function baseLines(
  outer: (theta: number) => number,
  s: number,
  from: P2 | null,
  perimeterFirst: boolean,
  perimN: number,
  /** Where the lines turn; defaults to one spacing inside `outer`. Pass a smooth one for textured edges. */
  innerR: (theta: number) => number = (t) => outer(t) - s,
): P2[][] {
  const FN = 720
  const inner: P2[] = []
  for (let k = 0; k < FN; k++) {
    const t = (k / FN) * Math.PI * 2
    const r = Math.max(0, innerR(t))
    inner.push([r * Math.cos(t), r * Math.sin(t)])
  }
  const seam0 = from ? Math.atan2(from[1], from[0]) : 0
  const loop = perimeterFirst ? perimeter(outer, seam0, perimN) : null
  const startAt: P2 | null = loop ? loop[loop.length - 1] : from

  // Pick the line angle whose first or last line has an end closest to the start point.
  let best: { scan: ReturnType<typeof scanLines>; seg: Seg; flip: boolean } | null = null
  let bestD = Infinity
  for (let i = 0; i < (startAt ? 36 : 1); i++) {
    const scan = scanLines(inner, s, (i / 36) * Math.PI)
    const [su, sv] = startAt ? [startAt[0] * Math.cos((i / 36) * Math.PI) + startAt[1] * Math.sin((i / 36) * Math.PI), -startAt[0] * Math.sin((i / 36) * Math.PI) + startAt[1] * Math.cos((i / 36) * Math.PI)] : [0, 0]
    for (const sg of scan.segs) {
      if (sg.line !== 0 && sg.line !== scan.m - 1) continue
      for (const flip of [false, true]) {
        const c = flip ? sg.b : sg.a
        const d = Math.hypot(c.u - su, c.v - sv)
        if (d < bestD) [bestD, best] = [d, { scan, seg: sg, flip }]
      }
    }
  }
  const pieces: P2[][] = loop ? [loop] : []
  if (best) {
    const { poly, segs, toXY } = best.scan
    // Path along the inner boundary between two crossings (the shorter way round), excluding the end points.
    const walk = (p: Cross, q: Cross): P2[] => {
      const fwd = (q.edge - p.edge + FN) % FN
      const back = FN - fwd
      const out: P2[] = []
      if (fwd <= back) for (let i = 1; i <= fwd; i++) out.push(poly[(p.edge + i) % FN])
      else for (let i = 0; i < back; i++) out.push(poly[(p.edge - i + FN) % FN])
      return out
    }
    const pathLen = (pts: P2[]) => {
      let l = 0
      for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
      return l
    }
    let piece: P2[] = []
    let cur: Cross | null = null
    let next: { seg: Seg; flip: boolean } | null = { seg: best.seg, flip: best.flip }
    while (next) {
      const { seg, flip } = next
      seg.done = true
      const [p, q] = flip ? [seg.b, seg.a] : [seg.a, seg.b]
      if (cur) {
        const turn = walk(cur, p)
        if (pathLen([[cur.u, cur.v], ...turn, [p.u, p.v]]) <= 3 * s) piece.push(...turn)
        else {
          pieces.push(piece.map(toXY))
          piece = []
        }
      }
      piece.push([p.u, p.v], [q.u, q.v])
      cur = q
      // Next: the nearest unfinished line end.
      next = null
      let nd = Infinity
      for (const sg of segs) {
        if (sg.done) continue
        const da = Math.hypot(sg.a.u - q.u, sg.a.v - q.v)
        const db = Math.hypot(sg.b.u - q.u, sg.b.v - q.v)
        if (da < nd) [nd, next] = [da, { seg: sg, flip: false }]
        if (db < nd) [nd, next] = [db, { seg: sg, flip: true }]
      }
    }
    if (piece.length) pieces.push(piece.map(toXY))
  }
  if (!perimeterFirst) {
    const lastPiece = pieces[pieces.length - 1]
    const last = lastPiece ? lastPiece[lastPiece.length - 1] : from
    pieces.push(perimeter(outer, last ? Math.atan2(last[1], last[0]) : 0, perimN))
  }
  return pieces
}

export function generateToolpath(project: Project, surface: Surface = makeSurface(project)): Toolpath {
  const { print, design } = project
  const printer = getPrinter(design.printerId)
  const warnings: Warning[] = []
  const h = Math.max(print.layerHeight, 0.1)
  let N = Math.max(12, Math.round(print.pointsPerRev))
  const H = surface.height
  // Keep the job to a size the browser (and the printer's controller) can handle.
  const revsEstimate = H / h + 2
  if (revsEstimate * N > MAX_WALL_POINTS) {
    N = Math.max(12, Math.floor(MAX_WALL_POINTS / revsEstimate))
    warnings.push({ level: 'warn', text: `Very large job — points per revolution reduced to ${N} to keep the file manageable.` })
  }
  const ox = print.originX
  const oy = print.originY
  const ePerMm = print.extrusionK * h * print.nozzle * print.flow
  const texFeatures = textureFeaturesAround(design.texture, Math.PI * 2 * Math.max(surface.maxR / surface.scale, 1))
  const b = new Builder()

  // The first layer sits at `f` (pressed thinner onto the bed); every later layer stacks `h` on top of it.
  const f = Math.min(Math.max(print.firstLayerHeight ?? h, 0.1), H)
  const baseCount = Math.max(0, Math.min(Math.round(print.baseLayers), Math.floor((H - f) / h)))
  const layerZ = (i: number) => f + i * h
  const baseTop = baseCount > 0 ? layerZ(baseCount - 1) : 0

  const z0 = Math.min(baseCount > 0 ? baseTop + h : f, H)
  const at = (theta: number, z: number): [number, number, number] => {
    const r = surface.radius(theta, z)
    return [ox + r * Math.cos(theta), oy + r * Math.sin(theta), z]
  }

  // --- Base: concentric rings tweening from a centre circle to the textured wall edge, optionally alternating
  // with line layers. Layers chain with short bridges where they can, and lift over the clay where they can't.
  const s = Math.max(print.baseSpacing, 0.5)
  if (baseCount > 0) {
    // Oversized footprint: the widest the form gets over the base and its first laps, so nothing overhangs the slab.
    const FN = 720
    const foot = new Array<number>(FN).fill(0)
    const tex = new Array<number>(FN)
    const zTop = Math.min(baseTop + 3 * h, H)
    for (let z = h * 0.5; z <= zTop + 1e-9; z += h * 0.5)
      for (let k = 0; k < FN; k++) foot[k] = Math.max(foot[k], surface.plain((k / FN) * Math.PI * 2, z))
    // The texture the base's outer edge follows: the strongest one in the first two laps above the base.
    // (Vertical waves flipping every layer are flat exactly at whole layers, so z0 alone can be blank.)
    let bestAmp = -1
    for (let q = 0; q < 8; q++) {
      const zq = Math.min(z0 + (q / 4) * h, H)
      let amp = 0
      const row = new Array<number>(FN)
      for (let k = 0; k < FN; k++) {
        const t = (k / FN) * Math.PI * 2
        row[k] = surface.radius(t, zq) - surface.plain(t, zq)
        amp += row[k] * row[k]
      }
      if (amp > bestAmp + 1e-9) {
        bestAmp = amp
        for (let k = 0; k < FN; k++) tex[k] = row[k]
      }
    }
    const fitted = print.baseMode !== 'oversized'
    const margin = fitted ? 0 : print.baseMargin
    // Ring geometry for one base layer. Oversized: the same footprint on every layer (one slab to trim back).
    // Fitted: each layer follows the profile at its own height, so the base continues the vase's form.
    const layerGeom = (z: number) => {
      let smoothArr = foot
      if (fitted) {
        smoothArr = new Array<number>(FN)
        for (let k = 0; k < FN; k++) smoothArr[k] = surface.plain((k / FN) * Math.PI * 2, z)
      }
      const shape = tweenShape(
        (t) => sectionRadius(smoothArr, t) + margin,
        (t) => sectionRadius(tex, t),
      )
      const outer = (t: number) => shape(1, t)
      let maxOuter = 0
      for (let k = 0; k < FN; k++) maxOuter = Math.max(maxOuter, outer((k / FN) * Math.PI * 2))
      return { shape, outer, maxOuter, n: Math.max(1, Math.ceil(maxOuter / s)) }
    }
    const geoms = Array.from({ length: baseCount }, (_, i) => layerGeom(layerZ(i)))
    const n = Math.max(...geoms.map((g) => g.n))
    // Points per ring: ~2 mm segments, capped (independently of the wall's resolution) and by the overall budget.
    const texN = bestAmp > 0 ? Math.max(N, Math.ceil(texFeatures * 6)) : 0
    let cap = Math.max(720, texN)
    if (n * cap * baseCount > MAX_BASE_POINTS) cap = Math.max(24, Math.floor(MAX_BASE_POINTS / (n * baseCount)))
    const pointsFor = (r: number) => Math.min(cap, Math.max(12, Math.ceil((2 * Math.PI * r) / 2), texN))
    const ePerMmLayer = print.extrusionK * h * s * print.flow * print.baseFlow
    // Set per layer: the first layer is only `f` thick, so it gets f/h of the clay.
    let ePerMmBase = ePerMmLayer
    const alternate = print.basePattern === 'alternate'

    const emit = (pieces: P2[][], z: number) => {
      pieces.forEach((pc, pi) => {
        pc.forEach(([x, y], j) => {
          if (j === 0) {
            if (b.count === 0) {
              b.push(ox + x, oy + y, z, 0, print.travelFeedrate, MoveKind.Travel)
              return
            }
            const [px, py, pz] = b.last()
            const d = Math.hypot(ox + x - px, oy + y - py)
            if (d <= 1.5 * s) {
              // Close enough: bridge within a layer, or a plain step up to the next layer.
              if (pi > 0) b.push(ox + x, oy + y, z, d * ePerMmBase, print.feedrate, MoveKind.Base)
              else b.push(ox + x, oy + y, z, 0, print.feedrate, MoveKind.Travel)
            } else {
              const lz = Math.max(pz, z) + LIFT
              b.push(px, py, lz, 0, print.travelFeedrate, MoveKind.Travel)
              b.push(ox + x, oy + y, lz, 0, print.travelFeedrate, MoveKind.Travel)
              b.push(ox + x, oy + y, z, 0, print.feedrate, MoveKind.Travel)
            }
            return
          }
          const [px, py] = b.last()
          const len = Math.hypot(ox + x - px, oy + y - py)
          b.push(ox + x, oy + y, z, len * ePerMmBase, print.feedrate, MoveKind.Base)
        })
      })
    }
    const cur = (): P2 | null => (b.count ? [b.last()[0] - ox, b.last()[1] - oy] : null)

    let seam = 0
    let ringLayers = 0
    for (let i = 0; i < baseCount; i++) {
      const z = layerZ(i)
      ePerMmBase = i === 0 ? (ePerMmLayer * f) / h : ePerMmLayer
      const { shape, outer, maxOuter, n } = geoms[i]
      const isLast = i === baseCount - 1
      const lines = alternate && i % 2 === 1
      if (lines) {
        const c = cur()
        // Start where the previous layer ended; the last base layer ends on its perimeter, ready for the wall.
        const perimeterFirst = !isLast && (!c || Math.hypot(c[0], c[1]) > maxOuter - 1.5 * s)
        // The lines turn on the smooth form one spacing in; only the perimeter carries the texture.
        emit(baseLines(outer, s, c, perimeterFirst, pointsFor(maxOuter), (t) => shape(1, t) - sectionRadius(tex, t) - s), z)
        continue
      }
      let outward: boolean
      if (!alternate) outward = (baseCount - 1 - i) % 2 === 0
      else if (isLast) outward = true
      else {
        const c = cur()
        outward = !c || Math.hypot(c[0], c[1]) < maxOuter / 2
      }
      const c = cur()
      if (!outward && c && alternate) seam = Math.atan2(c[1], c[0])
      else if (outward && i > 0) seam += GOLDEN_ANGLE
      let pts = baseRings(shape, n, s, seam, ringLayers++ % 2 === 1, pointsFor)
      if (!outward) pts = pts.reverse()
      emit([pts], z)
    }
  }

  // --- Wall
  const dTheta = (Math.PI * 2) / N
  let wallStart = 0
  let wallFrom = 0
  let wallRevs = (H - z0) / h + 1
  /** Lifts clear of the base to the wall's first point, or starts there; returns the wall's start angle. */
  const startWall = (first: (theta: number) => [number, number, number]) => {
    if (b.count > 0) {
      const [lx, ly] = b.last()
      wallStart = Math.atan2(ly - oy, lx - ox)
      const [x, y, z] = first(wallStart)
      if (Math.hypot(x - lx, y - ly) > 1.5 * s) {
        // Lift clear of the wet base, move to the wall line, then lower.
        b.push(lx, ly, baseTop + LIFT, 0, print.travelFeedrate, MoveKind.Travel)
        b.push(x, y, baseTop + LIFT, 0, print.travelFeedrate, MoveKind.Travel)
      }
      // Step up from the base onto the first wall revolution.
      b.push(x, y, z, 0, print.feedrate, MoveKind.Travel)
    } else {
      const [x, y, z] = first(wallStart)
      b.push(x, y, z, 0, print.travelFeedrate, MoveKind.Travel)
    }
    wallFrom = b.count - 1
  }
  const wallTo = (x: number, y: number, z: number, factor: number, feed = print.feedrate) => {
    const [px, py, pz] = b.last()
    const len = Math.hypot(x - px, y - py, z - pz)
    b.push(x, y, z, len * ePerMm * Math.max(factor, 0), feed, MoveKind.Wall)
  }
  // With no base the flat lap is the first layer, only `f` thick.
  const flatFactor = baseCount > 0 ? 1 : f / h
  const loft = surface.loft && surface.loftRadius ? { F: surface.loft, radius: surface.loftRadius } : null
  let layers: LayerRange | undefined
  let loftFeed: { min: number; max: number } | undefined

  if (loft) {
    // Non-planar loft: the spiral climbs in the loft parameter t, not in height. Each lap blends between the
    // sections below and above it, so its height and thickness vary around the vase, and E follows the thickness.
    const { F, radius } = loft
    const meanZ = (t: number) => {
      let sum = 0
      for (let k = 0; k < 72; k++) sum += F.zAt((k / 72) * Math.PI * 2, t)
      return sum / 72
    }
    // t0: where the wall starts, at the height of the first wall layer (the bottom of the loft is flat).
    let lo = 0
    let hi = 1
    for (let k = 0; k < 40; k++) {
      const mid = (lo + hi) / 2
      if (meanZ(mid) < z0) lo = mid
      else hi = mid
    }
    const t0 = lo
    const evenLaps = Math.max(1, Math.ceil((F.meanTop - z0) / h))
    // Small correction so the first lap is exactly flat at z0, fading out by the rim.
    const Z = (theta: number, t: number) => F.zAt(theta, t) + (z0 - F.zAt(theta, t0)) * (1 - (t - t0) / Math.max(1 - t0, 1e-9))
    const loR = (print.minLayerPct ?? 25) / 100
    const hiR = (print.maxLayerPct ?? 200) / 100
    // Lap starts in t: T[0] = t0 … T[laps] = 1. Even: equal steps. Fit: each lap's step is chosen from how fast the
    // loft climbs round that lap, so its thinnest and thickest points stay inside the layer limits where they can.
    const T = lapStarts(print.loftSpacing === 'even', t0, evenLaps, (t, dt) => {
      const g: number[] = []
      for (let k = 0; k < 72; k++) {
        const th = (k / 72) * Math.PI * 2
        g.push(Z(th, Math.min(t + dt, 1)) - Z(th, t))
      }
      return g
    }, { h, lo: loR * h, hi: hiR * h })
    const laps = T.length - 1
    /** t at spiral sample i (lap i / N); i ≤ 0 is the flat first lap. */
    const tOf = (i: number) => {
      if (i <= 0) return t0
      const k = Math.floor(i / N)
      if (k >= laps) return 1
      return T[k] + ((i - k * N) / N) * (T[k + 1] - T[k])
    }
    const point = (theta: number, t: number, lap: number): [number, number, number] => {
      const r = radius(theta, t, lap)
      return [ox + r * Math.cos(theta), oy + r * Math.sin(theta), Z(theta, t)]
    }
    // Steady clay flow: the feed follows 1 / thickness, so E per second (the auger's speed) stays the same and only
    // the head speeds up on thin layers and slows down on thick ones, within the feed limits.
    const steady = print.steadyFlow ?? true
    const feedLo = (print.feedrate * (print.minFeedPct ?? 50)) / 100
    const feedHi = (print.feedrate * (print.maxFeedPct ?? 250)) / 100
    const feedFor = (factor: number) => (steady ? Math.min(Math.max(print.feedrate / Math.max(factor, 1e-6), feedLo), feedHi) : print.feedrate)
    let feedMin = Infinity
    let feedMax = 0
    startWall((th) => point(th, t0, 0))
    for (let i = 1; i <= N; i++) {
      const [x, y] = point(wallStart + i * dTheta, t0, 0)
      wallTo(x, y, z0, flatFactor)
    }
    // Thickness of the lap at (theta, t): the gap down to the lap below at the same angle.
    let thin = 0
    let thick = 0
    let thinZ: [number, number] = [Infinity, -Infinity]
    let thickZ: [number, number] = [Infinity, -Infinity]
    let minRatio = Infinity
    let maxRatio = 0
    let minAt = 0
    let maxAt = 0
    let steep = 0
    let steepest = 0
    const slopeLimit = Math.tan(((print.maxSlope ?? 15) * Math.PI) / 180)
    const total = laps * N
    for (let i = 1; i <= total; i++) {
      const theta = wallStart + (N + i) * dTheta
      const t = tOf(i)
      const [x, y, z] = point(theta, t, i / N)
      const ratio = (z - Z(theta, tOf(i - N))) / h
      const [px, py, pz] = b.last()
      const feed = feedFor(ratio)
      wallTo(x, y, z, ratio, feed)
      if (i > N) {
        // Past the first lap's ramp: check thickness and tilt.
        feedMin = Math.min(feedMin, feed)
        feedMax = Math.max(feedMax, feed)
        if (ratio < minRatio) {
          minRatio = ratio
          minAt = z
        }
        if (ratio > maxRatio) {
          maxRatio = ratio
          maxAt = z
        }
        if (ratio < loR) {
          thin++
          thinZ = [Math.min(thinZ[0], z), Math.max(thinZ[1], z)]
        } else if (ratio > hiR) {
          thick++
          thickZ = [Math.min(thickZ[0], z), Math.max(thickZ[1], z)]
        }
        const run = Math.hypot(x - px, y - py)
        const slope = Math.abs(z - pz) / Math.max(run, 1e-9)
        steepest = Math.max(steepest, slope)
        if (slope > slopeLimit) steep++
      }
    }
    // Rim: one more lap along the top section, tapering to nothing (the lap below rises to meet it).
    for (let i = 1; i <= N; i++) {
      const theta = wallStart + (N + total + i) * dTheta
      const [x, y, z] = point(theta, 1, laps)
      const ratio = (z - Z(theta, tOf(total - N + i))) / h
      wallTo(x, y, z, ratio, feedFor(Math.max(ratio, 1)))
    }
    wallRevs = laps + 2
    if (Number.isFinite(feedMin)) loftFeed = { min: feedMin, max: feedMax }
    const mm = (v: [number, number]) => `${v[0].toFixed(0)}–${v[1].toFixed(0)} mm`
    const lapsOf = (count: number) => Math.max(1, Math.round(count / N))
    if (Number.isFinite(minRatio)) {
      layers = { min: minRatio * h, max: maxRatio * h, lo: loR * h, hi: hiR * h, minZ: minAt, maxZ: maxAt, layer: h, nozzle: print.nozzle }
      const lv = layerLevel(layers)
      if (thin > 0)
        warnings.push({ level: lv.thin === 'error' ? 'error' : 'warn', text: `Layers thin to ${layers.min.toFixed(1)} mm (${Math.round(minRatio * 100)} % of the layer height; limit ${Math.round(loR * 100)} %, ${lapsOf(thin)} laps' worth, at ${mm(thinZ)}): they may not stick.` })
      if (thick > 0 || lv.thick === 'error')
        warnings.push({
          level: lv.thick === 'error' ? 'error' : 'warn',
          text: `Layers thicken to ${layers.max.toFixed(1)} mm (${Math.round(maxRatio * 100)} % of the layer height; limit ${Math.round(hiR * 100)} %, ${lapsOf(Math.max(thick, 1))} laps' worth, at ${mm(thick > 0 ? thickZ : [maxAt, maxAt])})${lv.thick === 'error' ? `: thicker than the ${print.nozzle} mm nozzle can lay.` : ': more clay than the nozzle may lay well.'}`,
        })
    }
    if (steep > 0)
      warnings.push({ level: 'warn', text: `Laps tilt up to ${((Math.atan(steepest) * 180) / Math.PI).toFixed(0)}° (limit ${print.maxSlope ?? 15}°): the nozzle may touch the laps below.` })
    if (!F.monotonic) warnings.push({ level: 'error', text: `The loft folds back on itself${F.foldZ !== null ? ` near ${F.foldZ.toFixed(0)} mm` : ''}: move the Z offsets of neighbouring sections further apart.` })
    if (F.badSections.length)
      warnings.push({ level: 'error', text: `Section ${F.badSections.map((i) => i + 1).join(', ')} doesn't go once round the vase's axis: keep each section's points around the centre.` })
  } else {
    // One flat revolution, a continuous spiral, then a tapered flat revolution to level the rim.
    startWall((th) => at(th, z0))
    for (let i = 1; i <= N; i++) {
      const [x, y] = at(wallStart + i * dTheta, z0)
      wallTo(x, y, z0, flatFactor)
    }
    const spiralSteps = Math.max(0, Math.ceil(((H - z0) / h) * N))
    for (let i = 1; i <= spiralSteps; i++) {
      const z = Math.min(z0 + (h * i) / N, H)
      // The first spiral lap climbs off the flat lap: at angle θ the gap below is only h·θ/2π, so ramp the bead
      // up from nothing (the mirror of the rim taper) instead of laying a full bead on the start.
      const [x, y] = at(wallStart + (N + i) * dTheta, z)
      wallTo(x, y, z, Math.min(1, i / N))
    }
    if (spiralSteps > 0) {
      for (let i = 1; i <= N; i++) {
        const [x, y] = at(wallStart + (N + spiralSteps + i) * dTheta, H)
        wallTo(x, y, H, 1 - i / N)
      }
    }
  }

  // --- Pack + stats
  const { count, pos, e, feed, kind, time, t, printLength, totalE, maxR, wallR, volume } = packToolpath(b, print, wallFrom)

  // --- Checks
  const collisions = findCollisions(pos, kind, count, print, MoveKind.Wall, N)
  if (collisions.total > 0) {
    const a = collisions.areas[0]
    const allow = Math.max(print.collisionAllowance ?? 1, 0.1)
    const places = collisions.total === 1 ? 'one place' : `${collisions.total} places`
    warnings.push({
      level: a.depth >= allow * 3 ? 'error' : 'warn',
      text: `The nozzle hits earlier clay in ${places} (deepest ${a.depth.toFixed(1)} mm, ${a.part === 'cone' ? 'the cone' : 'the tip rim'} at ${a.z.toFixed(0)} mm, ${a.angle.toFixed(0)}° round). See Toolpath → Nozzle collisions.`,
    })
  }
  if (!surface.monotonic && !loft) warnings.push({ level: 'error', text: 'The profile folds back down on itself. Keep control points in rising height order.' })
  if (printer.shelfHeight && H > printer.shelfHeight && H <= printer.height)
    warnings.push({ level: 'warn', text: `Printed height ${H.toFixed(0)} mm is over ${printer.shelfHeight} mm — remove the shelf on the ${printer.name} before printing.` })
  if (H > printer.height) warnings.push({ level: 'error', text: `Height ${H.toFixed(0)} mm exceeds the ${printer.name} limit of ${printer.height} mm.` })
  const reach = maxR + Math.hypot(ox, oy) + print.nozzle / 2
  if (reach > printer.diameter / 2) warnings.push({ level: 'error', text: `Vase reaches ${(reach * 2).toFixed(0)} mm across — the bed is Ø${printer.diameter} mm.` })
  if (surface.maxOverhang > 35) warnings.push({ level: surface.maxOverhang > 50 ? 'error' : 'warn', text: `Overhang of ${surface.maxOverhang.toFixed(0)}° from vertical — wet clay usually sags beyond ~30–35°.` })
  if (h > print.nozzle) warnings.push({ level: 'warn', text: 'Layer height is larger than the nozzle diameter.' })
  if (surface.minR - textureMaxOffset(design.texture) < print.nozzle * 2) warnings.push({ level: 'warn', text: 'The neck is very narrow for this nozzle.' })
  if (texFeatures > 0 && texFeatures * 8 > N)
    warnings.push({ level: 'warn', text: `Only ${(N / texFeatures).toFixed(1)} points per ${design.texture.type === 'bubbles' ? 'bubble' : 'wave'} — raise points per revolution for a smoother texture.` })
  if (design.texture.type === 'image' && !design.texture.image)
    warnings.push({ level: 'warn', text: 'Image texture is selected but no picture is loaded — the wall is smooth.' })
  if (H < h * 2) warnings.push({ level: 'error', text: 'The vase is lower than two layers.' })

  return {
    count,
    pos,
    e,
    feed,
    kind,
    time,
    warnings,
    collisions,
    stats: {
      height: H,
      maxDiameter: wallR * 2,
      baseDiameter: baseCount > 0 ? maxR * 2 : 0,
      revolutions: wallRevs,
      baseLayers: baseCount,
      printLength,
      totalE,
      time: t,
      volume,
      ...(layers ? { layers } : {}),
      ...(loftFeed ? { loftFeed } : {}),
    },
  }
}

/**
 * Lap starts in the loft parameter t, from t0 to 1. `gaps(t, dt)` gives the gap (mm) round the lap at t for a step dt.
 * even: `evenLaps` equal steps. Otherwise each step balances the lap: its thinnest and thickest gaps are equally far
 * from the layer height (geometric mean = h), so where the loft climbs unevenly the thin side gets thicker and the
 * thick side stays below `hi`. A thin side is raised to `lo` where `hi` allows; the thick side never passes `hi`. The steps are scaled at the end so the last lap ends at t = 1.
 */
export function lapStarts(
  even: boolean,
  t0: number,
  evenLaps: number,
  gaps: (t: number, dt: number) => number[],
  lim: { h: number; lo: number; hi: number },
): number[] {
  const span = 1 - t0
  const dtEven = span / evenLaps
  if (even) return Array.from({ length: evenLaps + 1 }, (_, k) => (k === evenLaps ? 1 : t0 + k * dtEven))
  const T = [t0]
  let t = t0
  let dt = dtEven
  const cap = evenLaps * 4 + 10
  while (t < 1 - 1e-9 && T.length <= cap) {
    for (let pass = 0; pass < 4; pass++) {
      const probe = Math.max(Math.min(dt, 1 - t), 1e-6)
      const g = gaps(t, probe)
      const mean = g.reduce((a, v) => a + v, 0) / g.length
      if (!(mean > 0)) break
      // Gap per unit of t, round the lap.
      const a = Math.min(...g) / probe
      const c = Math.max(...g) / probe
      if (a <= 0) {
        // Folding back: no step helps the thin side, so keep the mean gap at the layer height.
        dt = lim.h / (mean / probe)
        continue
      }
      // Balanced: the thinnest and thickest point equally far from the layer height (their geometric mean is it).
      dt = lim.h / Math.sqrt(a * c)
      // Raise a thin side to the lower limit, but never push the thick side past the upper one.
      // (Aim 2 % inside each limit: the spiral blends one lap's step into the next.)
      if (a * dt < lim.lo * 1.02) dt = (lim.lo * 1.02) / a
      dt = Math.min(dt, (lim.hi * 0.98) / c)
    }
    dt = Math.max(dt, dtEven / 8)
    t += dt
    T.push(t)
  }
  // Stretch or shrink every step a little so the last lap ends exactly at the rim: drop the last step when that
  // stretches less than keeping it squeezes.
  if (T.length > 2 && T[T.length - 1] - 1 > 1 - T[T.length - 2]) T.pop()
  const end = T[T.length - 1]
  if (end - t0 > 0) for (let k = 1; k < T.length; k++) T[k] = t0 + ((T[k] - t0) * span) / (end - t0)
  T[T.length - 1] = 1
  return T
}
