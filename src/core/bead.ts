import { MoveKind, type Toolpath } from './toolpath'

/** Most path points turned into bead geometry; longer paths are thinned evenly within each run. */
export const MAX_BEAD_POINTS = 250_000
export const BEAD_SIDES = 8
const SIDES = BEAD_SIDES

export interface BeadMesh {
  /** three.js coordinates (x, z, −y), mm. */
  position: Float32Array
  normal: Float32Array
  index: Uint32Array
  /** For toolpath point i: how many indices draw everything up to and including the move that ends at i. */
  drawUpTo: Uint32Array
  /** True when the path was thinned to stay under MAX_BEAD_POINTS. */
  thinned: boolean
  /** Each continuous run of bead: [first vertex, number of rings]; rings are SIDES vertices each. */
  runs: [number, number][]
  /** Per-vertex RGB, when a point colour function was given. */
  color: Float32Array | null
}

/**
 * Sweep a clay bead cross-section (a rounded rectangle, `width` × `height`) along the extruding moves of a toolpath.
 * The toolpath z is the nozzle tip, i.e. the top of the bead. Travel moves break the bead.
 */
export function buildBead(
  tp: Toolpath,
  wallWidth: number,
  baseWidth: number,
  height: number,
  maxPoints = MAX_BEAD_POINTS,
  /** Colour of the move ending at point i (e.g. the flow heatmap). */
  pointColor?: (i: number) => [number, number, number],
  /** Bead height at point i, if it varies (non-planar layers); otherwise `height` everywhere. */
  heightAt?: (i: number) => number,
): BeadMesh {
  const n = tp.count
  const extruding = (i: number) => i > 0 && tp.kind[i] !== MoveKind.Travel && tp.e[i] > 0
  // Runs of consecutive extruding moves: [start point, end point] (the start point is where the first move begins).
  const runs: [number, number][] = []
  let total = 0
  for (let i = 1; i < n; i++) {
    if (!extruding(i)) continue
    const start = i - 1
    let end = i
    while (end + 1 < n && extruding(end + 1)) end++
    runs.push([start, end])
    total += end - start + 1
    i = end
  }
  const stride = Math.max(1, Math.ceil(total / maxPoints))

  // Chosen points per run (always keeping both ends).
  const chosen: number[][] = runs.map(([a, b]) => {
    const pts: number[] = []
    for (let i = a; i < b; i += stride) pts.push(i)
    pts.push(b)
    return pts
  })
  const ringCount = chosen.reduce((s, r) => s + r.length, 0)
  const segCount = chosen.reduce((s, r) => s + r.length - 1, 0)
  const position = new Float32Array(ringCount * SIDES * 3)
  const normal = new Float32Array(ringCount * SIDES * 3)
  const color = pointColor ? new Float32Array(ringCount * SIDES * 3) : null
  const index = new Uint32Array(segCount * SIDES * 6)
  const drawUpTo = new Uint32Array(n)

  // Cross-section: a squashed superellipse, so the bead looks like a pressed clay coil.
  const prof: [number, number][] = []
  for (let k = 0; k < SIDES; k++) {
    const a = (k / SIDES) * Math.PI * 2 + Math.PI / SIDES
    const c = Math.cos(a)
    const s = Math.sin(a)
    prof.push([Math.sign(c) * Math.sqrt(Math.abs(c)), Math.sign(s) * Math.sqrt(Math.abs(s))])
  }

  const P = (i: number): [number, number, number] => [tp.pos[i * 3], tp.pos[i * 3 + 1], tp.pos[i * 3 + 2]]
  let v = 0
  let ix = 0
  let lastPoint = 0
  const runVerts: [number, number][] = []
  chosen.forEach((pts) => {
    const base0 = v
    runVerts.push([base0, pts.length])
    for (let q = 0; q < pts.length; q++) {
      const i = pts[q]
      const [x, y, z] = P(i)
      // Horizontal direction of travel, averaged over the neighbouring segments.
      const [px, py] = P(pts[Math.max(0, q - 1)])
      const [nx, ny] = P(pts[Math.min(pts.length - 1, q + 1)])
      let tx = nx - px
      let ty = ny - py
      const tl = Math.hypot(tx, ty) || 1
      tx /= tl
      ty /= tl
      // Side vector (in the bed plane, perpendicular to travel).
      const sx = -ty
      const sy = tx
      const w = (tp.kind[pts[Math.min(pts.length - 1, q + 1)]] === MoveKind.Base ? baseWidth : wallWidth) / 2
      const hh = (heightAt ? heightAt(q === 0 ? pts[Math.min(pts.length - 1, 1)] : i) : height) / 2
      const cz = z - hh
      // A run's first point is where a travel ended: it takes the colour of the move leaving it.
      const rgb = pointColor ? pointColor(q === 0 ? pts[Math.min(pts.length - 1, 1)] : i) : null
      for (let k = 0; k < SIDES; k++) {
        const [a, b] = prof[k]
        const ox = sx * a * w
        const oy = sy * a * w
        const o = (v + k) * 3
        position[o] = x + ox
        position[o + 1] = cz + b * hh
        position[o + 2] = -(y + oy)
        // Normal of the ellipse-ish section.
        let nnx = (sx * a) / w
        let nny = (sy * a) / w
        let nnz = b / hh
        const nl = Math.hypot(nnx, nny, nnz) || 1
        nnx /= nl
        nny /= nl
        nnz /= nl
        normal[o] = nnx
        normal[o + 1] = nnz
        normal[o + 2] = -nny
        if (color && rgb) {
          color[o] = rgb[0]
          color[o + 1] = rgb[1]
          color[o + 2] = rgb[2]
        }
      }
      if (q > 0) {
        const r0 = base0 + (q - 1) * SIDES
        const r1 = base0 + q * SIDES
        for (let k = 0; k < SIDES; k++) {
          const k1 = (k + 1) % SIDES
          // Counter-clockwise seen from outside, so the outer faces are the front faces.
          index[ix++] = r0 + k
          index[ix++] = r0 + k1
          index[ix++] = r1 + k
          index[ix++] = r0 + k1
          index[ix++] = r1 + k1
          index[ix++] = r1 + k
        }
        // Every toolpath point up to this one draws everything built so far.
        for (let j = lastPoint; j <= i; j++) drawUpTo[j] = ix
        lastPoint = i + 1
      }
      v += SIDES
    }
  })
  for (let j = lastPoint; j < n; j++) drawUpTo[j] = ix
  return { position, normal, index, drawUpTo, thinned: stride > 1, runs: runVerts, color }
}
