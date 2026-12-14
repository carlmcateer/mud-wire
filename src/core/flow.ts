import { MoveKind, type Toolpath } from './toolpath'
import type { PrintSettings } from './types'

/** E per mm of a normal wall bead: the 100 % mark of the flow heatmap. */
export function nominalEPerMm(print: PrintSettings): number {
  return print.extrusionK * print.layerHeight * print.nozzle * print.flow
}

/**
 * Flow of each move compared with a normal wall bead (1 = 100 %), per toolpath point (the move ending there).
 * NaN for travel and for point 0. Shows the base flow, the thin first layer, the wall's start ramp and rim taper,
 * and the bridges between base rings.
 */
export function relativeFlow(tp: Toolpath, print: PrintSettings): Float32Array {
  const out = new Float32Array(tp.count).fill(NaN)
  const nominal = Math.max(nominalEPerMm(print), 1e-12)
  for (let i = 1; i < tp.count; i++) {
    if (tp.kind[i] === MoveKind.Travel) continue
    const len = Math.hypot(tp.pos[i * 3] - tp.pos[i * 3 - 3], tp.pos[i * 3 + 1] - tp.pos[i * 3 - 2], tp.pos[i * 3 + 2] - tp.pos[i * 3 - 1])
    out[i] = len > 1e-6 ? tp.e[i] / len / nominal : NaN
  }
  // A zero-length move takes its neighbour's value so the colours have no holes.
  for (let i = 1; i < tp.count; i++) if (Number.isNaN(out[i]) && tp.kind[i] !== MoveKind.Travel) out[i] = out[i - 1]
  return out
}

/**
 * The heatmap's colour range, as a span s: colours run on a log scale from 1/(1 + s) (blue) through 100 % (green) to
 * 1 + s (red). On a log scale half and double the clay are equally far from normal. 'auto' fits the span to the wall.
 */
export type FlowRange = 'auto' | '10' | '25' | '50'
export const FLOW_RANGES: FlowRange[] = ['auto', '10', '25', '50']
/** Auto never zooms in further than ±5 % (a flat print would otherwise colour its rounding noise), nor out past 2×. */
export const MIN_AUTO_SPAN = 0.05
export const MAX_SPAN = 1

/**
 * The span that fits the wall: the 99th percentile of how far its flow strays from 100 % (on the log scale). The
 * wall's first two laps (flat lap and start ramp) and its last lap (rim taper) are left out: they always run from
 * nothing, and would otherwise set the range.
 */
export function autoFlowSpan(tp: Toolpath, rel: Float32Array, pointsPerRev: number): number {
  let w0 = -1
  let w1 = -1
  for (let i = 1; i < tp.count; i++)
    if (tp.kind[i] === MoveKind.Wall) {
      if (w0 < 0) w0 = i
      w1 = i
    }
  if (w0 < 0) return MIN_AUTO_SPAN
  const N = Math.max(12, Math.round(pointsPerRev))
  const collect = (a: number, b: number) => {
    const out: number[] = []
    for (let i = a; i <= b; i++) if (tp.kind[i] === MoveKind.Wall && rel[i] > 0) out.push(Math.abs(Math.log(rel[i])))
    return out
  }
  let dev = collect(w0 + 2 * N, w1 - N)
  if (dev.length < N) dev = collect(w0, w1)
  if (dev.length === 0) return MIN_AUTO_SPAN
  dev.sort((a, b) => a - b)
  const span = Math.exp(dev[Math.floor(0.99 * (dev.length - 1))]) - 1
  return Math.min(Math.max(span, MIN_AUTO_SPAN), MAX_SPAN)
}

/** The span for a range setting. */
export function flowSpan(range: FlowRange, auto: () => number): number {
  return range === 'auto' ? auto() : Number(range) / 100
}

/** Heatmap stops over t ∈ [−1, 1] (−1 = least clay, 0 = 100 %, 1 = most). Blue = starved, green = normal, red = over. */
export const FLOW_STOPS: [number, [number, number, number]][] = [
  [-1, [0.15, 0.39, 0.92]], // #2563eb
  [-0.5, [0.02, 0.71, 0.83]], // #06b6d4
  [0, [0.09, 0.64, 0.29]], // #16a34a
  [0.5, [0.96, 0.62, 0.04]], // #f59e0b
  [1, [0.86, 0.15, 0.15]], // #dc2626
]

/** Heatmap colour (linear 0…1 RGB) for a relative flow, on a log scale spanning 1/(1 + span) … 1 + span. */
export function flowColor(rel: number, span = 0.5): [number, number, number] {
  if (!Number.isFinite(rel)) return [0.63, 0.63, 0.67]
  const t = rel <= 0 ? -1 : Math.min(Math.max(Math.log(rel) / Math.log(1 + Math.max(span, 1e-3)), -1), 1)
  const S = FLOW_STOPS
  for (let k = 1; k < S.length; k++) {
    if (t <= S[k][0]) {
      const [a, ca] = S[k - 1]
      const [b, cb] = S[k]
      const f = (t - a) / (b - a)
      return [ca[0] + (cb[0] - ca[0]) * f, ca[1] + (cb[1] - ca[1]) * f, ca[2] + (cb[2] - ca[2]) * f]
    }
  }
  return S[S.length - 1][1]
}

/** The relative flow at heatmap position t ∈ [−1, 1], for legend labels. */
export const flowAt = (t: number, span: number) => Math.pow(1 + span, t)

/** CSS gradient of the heatmap for legends, least … most. */
export const FLOW_GRADIENT_CSS = `linear-gradient(90deg, ${FLOW_STOPS.map(([v, c]) => `rgb(${c.map((x) => Math.round(x * 255)).join(',')}) ${((v + 1) / 2) * 100}%`).join(', ')})`
