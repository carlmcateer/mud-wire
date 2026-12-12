import type { Surface } from './surface'

/**
 * The vase sampled for the showcase morph: plain form → texture grows up the height → twist turns in.
 *
 * Column i, row j is sampled from the final surface at the *untwisted* angle θi + tw(zj), so turning row j by
 * k·tw(zj) gives the plain untwisted form at k = 0 and exactly the final, twisted surface at k = 1.
 */
export interface Morph {
  cols: number
  rows: number
  /** Printed height, mm. */
  height: number
  /** Smooth (untextured) radius per vertex, mm; rows × (cols + 1), the last column repeats the first. */
  plain: Float32Array
  /** Textured radius per vertex, mm. */
  textured: Float32Array
  /** Twist per row, radians. */
  twist: Float32Array
  /** True when the texture or twist changes anything (so the stage can skip a phase). */
  hasTexture: boolean
  /** Rim height per column (level, except on a non-planar loft), printed mm. */
  top: Float32Array
  hasTwist: boolean
}

export function buildMorph(surface: Surface, cols: number, rows: number): Morph {
  const H = surface.height
  const n = (rows + 1) * (cols + 1)
  const plain = new Float32Array(n)
  const textured = new Float32Array(n)
  const twist = new Float32Array(rows + 1)
  let maxTex = 0
  let maxTw = 0
  const top = new Float32Array(cols + 1)
  for (let i = 0; i <= cols; i++) top[i] = surface.topAt(((i % cols) / cols) * Math.PI * 2)
  for (let j = 0; j <= rows; j++) {
    const z0 = (H * j) / rows
    const tw = surface.twistAt(z0)
    twist[j] = tw
    maxTw = Math.max(maxTw, Math.abs(tw))
    for (let i = 0; i <= cols; i++) {
      const th = ((i % cols) / cols) * Math.PI * 2 + tw
      const k = j * (cols + 1) + i
      const z = (top[i] * j) / rows
      plain[k] = surface.plain(th, z)
      textured[k] = surface.radius(th, z)
      maxTex = Math.max(maxTex, Math.abs(textured[k] - plain[k]))
    }
  }
  return { cols, rows, height: H, plain, textured, twist, top, hasTexture: maxTex > 0.05, hasTwist: maxTw > 1e-3 }
}

const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))

/** Texture growth at fraction zf (0 bottom … 1 top) of the height for sweep progress p (0 … 1): rises from the foot. */
export function growSweep(p: number, zf: number, band = 0.35): number {
  return smooth((p * (1 + band) - zf) / band)
}

/**
 * Write the morph's vertex positions (three.js coordinates: x, z up, −y; centred on the axis) for
 * twist progress k (0 … 1) and texture growth p (0 … 1).
 */
export function morphPositions(m: Morph, k: number, p: number, out: Float32Array): Float32Array {
  const { cols, rows } = m
  let o = 0
  for (let j = 0; j <= rows; j++) {
    const zf = j / rows
    const g = p >= 1 ? 1 : p <= 0 ? 0 : growSweep(p, zf)
    const rot = k * m.twist[j]
    for (let i = 0; i <= cols; i++) {
      const idx = j * (cols + 1) + i
      const r = m.plain[idx] + g * (m.textured[idx] - m.plain[idx])
      const a = ((i % cols) / cols) * Math.PI * 2 + rot
      out[o++] = r * Math.cos(a)
      out[o++] = m.top[i] * zf
      out[o++] = -r * Math.sin(a)
    }
  }
  return out
}
