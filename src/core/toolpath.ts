import { getPrinter } from './printers'
import { makeSurface, type Surface } from './surface'
import { textureMaxOffset } from './textures'
import type { Project, Warning } from './types'

export const MoveKind = { Travel: 0, Base: 1, Wall: 2 } as const
export type MoveKind = (typeof MoveKind)[keyof typeof MoveKind]

export interface ToolpathStats {
  height: number
  maxDiameter: number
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
}

const MAX_WALL_POINTS = 1_200_000
const MAX_BASE_POINTS = 400_000

class Builder {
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
 * Spiral base layer, inward from the wall outline to the centre.
 * Returns points [x, y] relative to the axis.
 */
function baseSpiralInward(surface: Surface, z: number, spacing: number, ptsPerRev: number, seg: number): [number, number][] {
  let maxOutline = 0
  for (let i = 0; i < 360; i++) maxOutline = Math.max(maxOutline, surface.radius((i / 360) * Math.PI * 2, z))
  const pts: [number, number][] = []
  const maxStep = (Math.PI * 2) / ptsPerRev
  let theta = 0
  let guard = 0
  while (guard++ < 2_000_000) {
    const t = (spacing * theta) / (Math.PI * 2)
    const r = Math.max(0, surface.radius(theta, z) - t)
    const x = r * Math.cos(theta)
    const y = r * Math.sin(theta)
    const prev = pts[pts.length - 1]
    if (!prev || Math.hypot(x - prev[0], y - prev[1]) > 0.3) pts.push([x, y])
    if (t >= maxOutline) break
    theta += Math.min(maxStep, seg / Math.max(r, seg))
  }
  return pts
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
  const b = new Builder()

  const baseCount = Math.max(0, Math.min(Math.round(print.baseLayers), Math.floor(H / h) - 1))
  const baseTop = baseCount * h

  // --- Base: spiral layers, alternating in/out so there is no travel. The last layer ends at the outer edge.
  if (baseCount > 0) {
    const R = surface.maxR + textureMaxOffset(design.texture)
    const perLayer = (Math.PI * R * R) / Math.max(print.baseSpacing, 0.5) / 2
    const baseSeg = Math.max(2, (2 * perLayer * baseCount) / MAX_BASE_POINTS)
    const ePerMmBase = print.extrusionK * h * print.baseSpacing * print.flow * print.baseFlow
    for (let i = 0; i < baseCount; i++) {
      const z = h * (i + 1)
      // Each spiral turn has up to baseN points; bound turns × baseN × layers.
      const turns = R / Math.max(print.baseSpacing, 0.5)
      const baseN = Math.max(24, Math.min(N, Math.floor(MAX_BASE_POINTS / Math.max(turns * baseCount, 1))))
      let pts = baseSpiralInward(surface, z, Math.max(print.baseSpacing, 0.5), baseN, baseSeg)
      const outward = (baseCount - 1 - i) % 2 === 0
      if (outward) pts = pts.reverse()
      pts.forEach(([x, y], j) => {
        if (j === 0) {
          b.push(ox + x, oy + y, z, 0, b.count === 0 ? print.travelFeedrate : print.feedrate, MoveKind.Travel)
          return
        }
        const [px, py] = b.last()
        const len = Math.hypot(ox + x - px, oy + y - py)
        b.push(ox + x, oy + y, z, len * ePerMmBase, print.feedrate, MoveKind.Base)
      })
    }
  }

  // --- Wall: one flat revolution, a continuous spiral, then a tapered flat revolution to level the rim.
  const z0 = Math.min(baseTop + h, H)
  const at = (theta: number, z: number): [number, number, number] => {
    const r = surface.radius(theta, z)
    return [ox + r * Math.cos(theta), oy + r * Math.sin(theta), z]
  }
  const wallPoint = (theta: number, z: number, factor: number) => {
    const [x, y] = at(theta, z)
    if (b.count === 0) {
      b.push(x, y, z, 0, print.travelFeedrate, MoveKind.Travel)
      return
    }
    const [px, py, pz] = b.last()
    const len = Math.hypot(x - px, y - py, z - pz)
    b.push(x, y, z, len * ePerMm * factor, print.feedrate, MoveKind.Wall)
  }
  const dTheta = (Math.PI * 2) / N
  if (b.count > 0) {
    // Step up from the base onto the first wall revolution.
    const [x, y] = at(0, z0)
    b.push(x, y, z0, 0, print.feedrate, MoveKind.Travel)
  } else wallPoint(0, z0, 0)
  for (let i = 1; i <= N; i++) wallPoint(i * dTheta, z0, 1)
  const spiralSteps = Math.max(0, Math.ceil(((H - z0) / h) * N))
  for (let i = 1; i <= spiralSteps; i++) {
    const z = Math.min(z0 + (h * i) / N, H)
    wallPoint((N + i) * dTheta, z, 1)
  }
  if (spiralSteps > 0) {
    for (let i = 1; i <= N; i++) wallPoint((N + spiralSteps + i) * dTheta, H, 1 - i / N)
  }

  // --- Pack + stats
  const count = b.count
  const pos = new Float32Array(b.pos)
  const e = new Float32Array(b.e)
  const feed = new Float32Array(b.feed)
  const kind = new Uint8Array(b.kind)
  const time = new Float32Array(count)
  let t = 0
  let printLength = 0
  let totalE = 0
  let maxR = 0
  for (let i = 0; i < count; i++) {
    const x = pos[i * 3] - ox
    const y = pos[i * 3 + 1] - oy
    maxR = Math.max(maxR, Math.hypot(x, y))
    if (i > 0) {
      const len = Math.hypot(pos[i * 3] - pos[i * 3 - 3], pos[i * 3 + 1] - pos[i * 3 - 2], pos[i * 3 + 2] - pos[i * 3 - 1])
      t += (len / Math.max(feed[i], 1)) * 60
      if (kind[i] !== MoveKind.Travel) printLength += len
    }
    totalE += e[i]
    time[i] = t
  }
  const volume = (totalE / Math.max(print.extrusionK * print.flow, 1e-9)) / 1000

  // --- Checks
  if (!surface.monotonic) warnings.push({ level: 'error', text: 'The profile folds back down on itself. Keep control points in rising height order.' })
  if (H > printer.height) warnings.push({ level: 'error', text: `Height ${H.toFixed(0)} mm exceeds the ${printer.name} limit of ${printer.height} mm.` })
  const reach = maxR + Math.hypot(ox, oy) + print.nozzle / 2
  if (reach > printer.diameter / 2) warnings.push({ level: 'error', text: `Vase reaches ${(reach * 2).toFixed(0)} mm across — the bed is Ø${printer.diameter} mm.` })
  if (surface.maxOverhang > 35) warnings.push({ level: surface.maxOverhang > 50 ? 'error' : 'warn', text: `Overhang of ${surface.maxOverhang.toFixed(0)}° from vertical — wet clay usually sags beyond ~30–35°.` })
  if (h > print.nozzle) warnings.push({ level: 'warn', text: 'Layer height is larger than the nozzle diameter.' })
  if (surface.minR - textureMaxOffset(design.texture) < print.nozzle * 2) warnings.push({ level: 'warn', text: 'The neck is very narrow for this nozzle.' })
  if (design.texture.type !== 'none' && design.texture.count * 8 > N)
    warnings.push({ level: 'warn', text: `Only ${(N / design.texture.count).toFixed(1)} points per wave — raise points per revolution for a smoother texture.` })
  if (H < h * 2) warnings.push({ level: 'error', text: 'The vase is lower than two layers.' })

  return {
    count,
    pos,
    e,
    feed,
    kind,
    time,
    warnings,
    stats: {
      height: H,
      maxDiameter: maxR * 2,
      revolutions: (H - z0) / h + 1,
      baseLayers: baseCount,
      printLength,
      totalE,
      time: t,
      volume,
    },
  }
}
