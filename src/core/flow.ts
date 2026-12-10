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

/** Heatmap stops: relative flow → colour. Blue = starved, green = normal, red = over. */
export const FLOW_STOPS: [number, [number, number, number]][] = [
  [0, [0.15, 0.39, 0.92]], // #2563eb
  [0.5, [0.02, 0.71, 0.83]], // #06b6d4
  [1, [0.09, 0.64, 0.29]], // #16a34a
  [1.25, [0.96, 0.62, 0.04]], // #f59e0b
  [1.5, [0.86, 0.15, 0.15]], // #dc2626
]

/** Heatmap colour (linear 0…1 RGB) for a relative flow. */
export function flowColor(rel: number): [number, number, number] {
  if (!Number.isFinite(rel)) return [0.63, 0.63, 0.67]
  const S = FLOW_STOPS
  if (rel <= S[0][0]) return S[0][1]
  for (let k = 1; k < S.length; k++) {
    if (rel <= S[k][0]) {
      const [a, ca] = S[k - 1]
      const [b, cb] = S[k]
      const t = (rel - a) / (b - a)
      return [ca[0] + (cb[0] - ca[0]) * t, ca[1] + (cb[1] - ca[1]) * t, ca[2] + (cb[2] - ca[2]) * t]
    }
  }
  return S[S.length - 1][1]
}

/** CSS gradient of the heatmap for legends, 0 … 150 %. */
export const FLOW_GRADIENT_CSS = `linear-gradient(90deg, ${FLOW_STOPS.map(([v, c]) => `rgb(${c.map((x) => Math.round(x * 255)).join(',')}) ${(v / 1.5) * 100}%`).join(', ')})`
