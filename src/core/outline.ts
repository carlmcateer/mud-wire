/** 2D outlines (plan-view sections) → normalised polar radii. */

export type Pt = [number, number]
export type Loop = Pt[]

export const SECTION_STEPS = 360

export function loopArea(loop: Loop): number {
  let a = 0
  for (let i = 0; i < loop.length; i++) {
    const [x0, y0] = loop[i]
    const [x1, y1] = loop[(i + 1) % loop.length]
    a += x0 * y1 - x1 * y0
  }
  return a / 2
}

function centroid(loop: Loop): Pt {
  let a = 0
  let cx = 0
  let cy = 0
  for (let i = 0; i < loop.length; i++) {
    const [x0, y0] = loop[i]
    const [x1, y1] = loop[(i + 1) % loop.length]
    const c = x0 * y1 - x1 * y0
    a += c
    cx += (x0 + x1) * c
    cy += (y0 + y1) * c
  }
  if (Math.abs(a) < 1e-12) {
    const n = loop.length
    return [loop.reduce((s, p) => s + p[0], 0) / n, loop.reduce((s, p) => s + p[1], 0) / n]
  }
  return [cx / (3 * a), cy / (3 * a)]
}

function isClosed(loop: Loop, tol: number) {
  if (loop.length < 3) return false
  const a = loop[0]
  const b = loop[loop.length - 1]
  return Math.hypot(a[0] - b[0], a[1] - b[1]) <= tol
}

/** Join open polylines whose endpoints touch into longer chains / closed loops. */
export function chainPieces(pieces: Loop[], tol: number): Loop[] {
  const open = pieces.filter((p) => p.length >= 2).map((p) => p.slice())
  const out: Loop[] = []
  const d = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1])
  while (open.length) {
    let cur = open.pop()!
    let grew = true
    while (grew && !isClosed(cur, tol)) {
      grew = false
      for (let i = 0; i < open.length; i++) {
        const p = open[i]
        const head = cur[0]
        const tail = cur[cur.length - 1]
        if (d(tail, p[0]) <= tol) cur = cur.concat(p.slice(1))
        else if (d(tail, p[p.length - 1]) <= tol) cur = cur.concat(p.slice(0, -1).reverse())
        else if (d(head, p[p.length - 1]) <= tol) cur = p.slice(0, -1).concat(cur)
        else if (d(head, p[0]) <= tol) cur = p.slice(1).reverse().concat(cur)
        else continue
        open.splice(i, 1)
        grew = true
        break
      }
    }
    out.push(cur)
  }
  return out
}

export interface PolarResult {
  radii: number[]
  aspect: number
  warnings: string[]
}

/**
 * Pick the largest loop, then cast rays from its centroid and keep the outermost hit per angle.
 * The result is normalised so the largest radius is 1.
 */
export function polarize(loops: Loop[], steps = SECTION_STEPS): PolarResult {
  const warnings: string[] = []
  const candidates = loops.filter((l) => l.length >= 3)
  if (!candidates.length) throw new Error('No closed shape found in the file.')
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const l of candidates) for (const [x, y] of l) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y)
  }
  const size = Math.max(maxX - minX, maxY - minY, 1e-9)
  const tol = size * 0.01
  const closed = candidates.filter((l) => isClosed(l, tol))
  const pool = closed.length ? closed : candidates
  if (!closed.length) warnings.push('The outline is not closed — it was closed automatically.')
  const loop = pool.reduce((best, l) => (Math.abs(loopArea(l)) > Math.abs(loopArea(best)) ? l : best))
  if (pool.length > 1) warnings.push(`Found ${pool.length} shapes — using the largest.`)

  const c = centroid(loop)
  const radii = new Array<number>(steps).fill(0)
  let multiHit = false
  for (let k = 0; k < steps; k++) {
    const a = (k / steps) * Math.PI * 2
    const dx = Math.cos(a)
    const dy = Math.sin(a)
    let best = 0
    let first = Infinity
    for (let i = 0; i < loop.length; i++) {
      const p = loop[i]
      const q = loop[(i + 1) % loop.length]
      const ex = q[0] - p[0]
      const ey = q[1] - p[1]
      const den = dx * ey - dy * ex
      if (Math.abs(den) < 1e-15) continue
      const wx = p[0] - c[0]
      const wy = p[1] - c[1]
      const t = (wx * ey - wy * ex) / den
      const u = (wx * dy - wy * dx) / den
      if (t > 0 && u >= 0 && u <= 1) {
        best = Math.max(best, t)
        first = Math.min(first, t)
      }
    }
    if (best > 0 && first < best * 0.97) multiHit = true
    radii[k] = best
  }
  // Fill any missed rays from neighbours.
  for (let k = 0; k < steps; k++) if (radii[k] <= 0) radii[k] = Math.max(radii[(k + steps - 1) % steps], radii[(k + 1) % steps])
  const max = Math.max(...radii)
  if (!(max > 0)) throw new Error('Could not read the outline shape.')
  if (multiHit) warnings.push('Parts of the outline fold back inward; the outermost edge is used.')
  let bx0 = Infinity, bx1 = -Infinity, by0 = Infinity, by1 = -Infinity
  for (const [x, y] of loop) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y) }
  return { radii: radii.map((r) => Math.round((r / max) * 1e5) / 1e5), aspect: (bx1 - bx0) / Math.max(by1 - by0, 1e-9), warnings }
}

/** Interpolated normalised radius at angle theta (rad). */
export function sectionRadius(radii: number[], theta: number): number {
  const n = radii.length
  let f = ((theta / (Math.PI * 2)) % 1) * n
  if (f < 0) f += n
  const i = Math.floor(f)
  const t = f - i
  return radii[i % n] * (1 - t) + radii[(i + 1) % n] * t
}
