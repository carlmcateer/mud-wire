/**
 * Gumball edits of a non-planar loft: move, rotate and scale any picked control points, across sections.
 *
 * Points live in "edit space", design mm: plan x, y and height section.z + dz. (The tilt and wave tools add to the
 * height on top; they are left alone.) A section with every point picked moves as a whole: its height changes
 * rather than its points' offsets.
 */
import { customOf, LOFT_LIMITS, nearestPoint, symApply, symmetrize, toolOffset } from './loft'
import type { LoftData, LoftPoint } from './types'

export interface PointRef {
  /** Section index. */
  s: number
  /** Point index in that section. */
  i: number
}

export type Vec3 = [number, number, number]
export type Axis = 0 | 1 | 2

export interface LoftXform {
  move?: Vec3
  rotate?: { axis: Axis; rad: number }
  scale?: Vec3
}

const valid = (loft: LoftData, r: PointRef) => !!loft.sections[r.s]?.points[r.i]

/** Edit-space position of a point. */
export function editPos(loft: LoftData, r: PointRef): Vec3 {
  const sec = loft.sections[r.s]
  const p = sec.points[r.i]
  return [p.x, p.y, sec.z + p.dz]
}

/** Where the point is drawn: on its section, tilt and wave included. */
export function displayPos(loft: LoftData, r: PointRef): Vec3 {
  const sec = loft.sections[r.s]
  const p = sec.points[r.i]
  return [p.x, p.y, sec.z + p.dz + toolOffset(sec, p.x, p.y)]
}

const mean = (vs: Vec3[]): Vec3 => {
  const n = Math.max(vs.length, 1)
  return [vs.reduce((t, v) => t + v[0], 0) / n, vs.reduce((t, v) => t + v[1], 0) / n, vs.reduce((t, v) => t + v[2], 0) / n]
}

/** The gumball's pivot: the middle of the picked points (edit space). */
export const pivotOf = (loft: LoftData, refs: PointRef[]) => mean(refs.filter((r) => valid(loft, r)).map((r) => editPos(loft, r)))
/** The gumball's drawn position: the middle of the picked points as drawn. */
export const drawnPivotOf = (loft: LoftData, refs: PointRef[]) => mean(refs.filter((r) => valid(loft, r)).map((r) => displayPos(loft, r)))

/** Apply a transform about centre c: scale, then rotate, then move. */
export function applyXform(p: Vec3, c: Vec3, xf: LoftXform): Vec3 {
  let v: Vec3 = [p[0] - c[0], p[1] - c[1], p[2] - c[2]]
  if (xf.scale) v = [v[0] * xf.scale[0], v[1] * xf.scale[1], v[2] * xf.scale[2]]
  if (xf.rotate) {
    const { axis, rad } = xf.rotate
    const co = Math.cos(rad)
    const si = Math.sin(rad)
    const [a, b] = axis === 0 ? [1, 2] : axis === 1 ? [2, 0] : [0, 1]
    const va = v[a]
    const vb = v[b]
    v[a] = va * co - vb * si
    v[b] = va * si + vb * co
  }
  const m = xf.move ?? [0, 0, 0]
  return [v[0] + c[0] + m[0], v[1] + c[1] + m[1], v[2] + c[2] + m[2]]
}

const r2 = (v: number) => Math.round(v * 100) / 100 + 0
const clampDz = (v: number) => Math.min(Math.max(v, -LOFT_LIMITS.maxDz), LOFT_LIMITS.maxDz)

/**
 * Transform the picked points of `loft` about centre c. Returns the new loft and the picks' new indices (a
 * symmetric section is rebuilt from its first slice, which can reorder its points).
 */
export function transformLoft(
  loft: LoftData,
  refs: PointRef[],
  xf: LoftXform,
  c: Vec3,
  /** Change the points' height offsets only, never a section's height (the height strip). */
  opts: { offsetsOnly?: boolean } = {},
): { loft: LoftData; refs: PointRef[] } {
  const picks = refs.filter((r) => valid(loft, r))
  const bySec = new Map<number, number[]>()
  for (const r of picks) bySec.set(r.s, [...(bySec.get(r.s) ?? []), r.i])
  const target = new Map<string, Vec3>()
  for (const r of picks) target.set(`${r.s}:${r.i}`, applyXform(editPos(loft, r), c, xf))

  // Whole sections move as a whole: their height follows the mean rise of their points, kept between neighbours.
  const newZ = loft.sections.map((s) => s.z)
  const full = new Set<number>()
  for (const [s, idx] of bySec) {
    if (opts.offsetsOnly || s === 0 || new Set(idx).size !== loft.sections[s].points.length) continue
    full.add(s)
    const rise = idx.reduce((t, i) => t + target.get(`${s}:${i}`)![2] - editPos(loft, { s, i })[2], 0) / idx.length
    newZ[s] = loft.sections[s].z + rise
  }
  // A whole section's offsets are measured from where it was dragged to, so its shape rides along unchanged even
  // when the height stops at a neighbour or is rounded.
  const zRef = [...newZ]
  for (let s = 1; s < newZ.length; s++) {
    const lo = newZ[s - 1] + LOFT_LIMITS.minGap
    const hi = s + 1 < newZ.length ? newZ[s + 1] - LOFT_LIMITS.minGap : 5000
    newZ[s] = Math.round(Math.min(Math.max(newZ[s], lo), Math.max(lo, hi)) * 10) / 10
    if (!full.has(s)) zRef[s] = newZ[s]
  }

  const newRefs: PointRef[] = []
  const sections = loft.sections.map((sec, s) => {
    const idx = bySec.get(s)
    if (!idx) return sec
    const z = newZ[s]
    const moved = (i: number): LoftPoint => {
      const t = target.get(`${s}:${i}`)!
      return { x: r2(t[0]), y: r2(t[1]), dz: s === 0 ? 0 : r2(clampDz(t[2] - zRef[s])) }
    }
    const xyChanged = idx.some((i) => {
      const t = target.get(`${s}:${i}`)!
      return Math.abs(t[0] - sec.points[i].x) > 1e-6 || Math.abs(t[1] - sec.points[i].y) > 1e-6
    })
    const shape = xyChanged ? customOf(sec) : sec.shape
    if (!sec.symmetry) {
      const points = sec.points.map((p, i) => (idx.includes(i) ? moved(i) : full.has(s) ? p : { ...p }))
      idx.forEach((i) => newRefs.push({ s, i }))
      return { ...sec, z, shape, points }
    }
    // Symmetric, every point picked: the whole shape takes the transform exactly as drawn. Turned about the axis, its
    // pattern turns with it; if the result is no longer symmetric (stretched one way, say), symmetry is switched off.
    if (full.has(s)) {
      const rot = xf.rotate
      const points = sec.points.map((_, i) => moved(i))
      const symmetry =
        rot && rot.axis === 2 && Math.hypot(c[0], c[1]) < 1
          ? { ...sec.symmetry, angle: Math.round(((((sec.symmetry.angle ?? 0) + (rot.rad * 180) / Math.PI) % 360) + 360) % 360 * 100) / 100 }
          : sec.symmetry
      const ideal = symmetrize(points, symmetry)
      const still = ideal.length === points.length && points.every((p) => ideal.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < 0.1 && Math.abs(p.dz - q.dz) < 0.1))
      idx.forEach((i) => newRefs.push({ s, i }))
      const { symmetry: _, ...rest } = sec
      return still ? { ...sec, z, shape, points, symmetry } : { ...rest, z, shape, points }
    }
    // Otherwise each group of copies follows its first picked point.
    const points = symApply(sec.points, idx.map((i) => ({ i, p: moved(i) })), sec.symmetry)
    for (const i of idx) {
      const t = target.get(`${s}:${i}`)!
      const n = nearestPoint(points, t[0], t[1])
      if (!newRefs.some((r) => r.s === s && r.i === n)) newRefs.push({ s, i: n })
    }
    return { ...sec, z, shape, points }
  })
  return { loft: { ...loft, sections }, refs: newRefs }
}

/** All the points of a section, as picks. */
export const sectionRefs = (loft: LoftData, s: number): PointRef[] => loft.sections[s]?.points.map((_, i) => ({ s, i })) ?? []
