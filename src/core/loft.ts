/**
 * Non-planar loft (experimental): a vase lofted through stacked closed section curves whose control points can also
 * move up and down. The wall spiral follows the loft's own height parameter t (0 at the bed, 1 at the rim), so each
 * lap blends between the sections below and above it, tilts with them, and varies in thickness around the vase.
 *
 * Geometry is kept polar about the vase axis: every section must be star-shaped about it (a ray from the axis crosses
 * it once). The loft is then two grids over (angle, t): radius and height.
 */
import type { BaseLoftShape, LoftContinuity, LoftSymmetry, LoftData, LoftPoint, LoftSection, LoftShape } from './types'

const TAU = Math.PI * 2

// --- Section curves: closed, uniform, periodic B-splines ------------------------------------------------------------

/** Degree for a continuity: G1 → 2, G2 → 3, G3 → 4 (a uniform B-spline of degree p is C^(p−1)). */
export const degreeFor = (c: LoftContinuity) => c + 1

/** Cardinal B-spline of degree p, supported on [0, p + 1]. */
function cardinal(p: number, x: number): number {
  if (x < 0 || x >= p + 1) return 0
  if (p === 0) return 1
  return (x * cardinal(p - 1, x) + (p + 1 - x) * cardinal(p - 1, x - 1)) / p
}

/**
 * A point of the closed curve through (well, guided by) `pts`, at u ∈ [0, n): u = k is nearest control point k.
 * Returns [x, y, dz].
 */
export function evalClosed(pts: LoftPoint[], degree: number, u: number): [number, number, number] {
  const n = pts.length
  const p = Math.min(degree, n - 1)
  const shift = (p + 1) / 2
  let x = 0
  let y = 0
  let dz = 0
  const k0 = Math.floor(u - shift)
  for (let k = k0; k <= k0 + p + 1; k++) {
    const w = cardinal(p, u - k + shift)
    if (w === 0) continue
    const P = pts[((k % n) + n) % n]
    x += P.x * w
    y += P.y * w
    dz += P.dz * w
  }
  return [x, y, dz]
}

/** Sample the closed curve: `samples` points, evenly in the curve parameter. */
export function sampleClosed(pts: LoftPoint[], degree: number, samples: number): [number, number, number][] {
  const out: [number, number, number][] = []
  for (let i = 0; i < samples; i++) out.push(evalClosed(pts, degree, (i / samples) * pts.length))
  return out
}

// --- Shapes → control points --------------------------------------------------------------------------------------

/** Control points for a shape, scaled so the curve (at this degree) is exactly w × d across before rotation. */
export function shapePoints(shape: LoftShape, degree: number): LoftPoint[] {
  if (shape.kind === 'custom') return []
  let unit: [number, number][] = []
  if (shape.kind === 'ellipse') {
    for (let k = 0; k < 8; k++) unit.push([Math.cos((k / 8) * TAU), Math.sin((k / 8) * TAU)])
  } else if (shape.kind === 'squircle') {
    const e = 2 / Math.max(shape.power, 1)
    const sg = (v: number) => Math.sign(v) * Math.abs(v) ** e
    for (let k = 0; k < 16; k++) unit.push([sg(Math.cos((k / 16) * TAU)), sg(Math.sin((k / 16) * TAU))])
  } else {
    const n = Math.max(3, Math.round(shape.sides))
    const rho = Math.min(Math.max(shape.rounding, 0.02), 1) / 2
    const corner = (k: number): [number, number] => [Math.cos((k / n) * TAU), Math.sin((k / n) * TAU)]
    for (let k = 0; k < n; k++) {
      const [cx, cy] = corner(k)
      const [px, py] = corner(k - 1)
      const [nx, ny] = corner(k + 1)
      unit.push([cx + (px - cx) * rho, cy + (py - cy) * rho])
      unit.push([cx + (nx - cx) * rho, cy + (ny - cy) * rho])
    }
  }
  const pts = unit.map(([x, y]) => ({ x, y, dz: 0 }))
  const curve = sampleClosed(pts, degree, 512)
  let x0 = Infinity
  let x1 = -Infinity
  let y0 = Infinity
  let y1 = -Infinity
  for (const [x, y] of curve) {
    x0 = Math.min(x0, x)
    x1 = Math.max(x1, x)
    y0 = Math.min(y0, y)
    y1 = Math.max(y1, y)
  }
  const sx = shape.w / Math.max(x1 - x0, 1e-9)
  const sy = shape.d / Math.max(y1 - y0, 1e-9)
  const rot = (shape.rotate * Math.PI) / 180
  const c = Math.cos(rot)
  const s = Math.sin(rot)
  unit = pts.map((q) => [q.x * sx, q.y * sy])
  return unit.map(([x, y]) => ({ x: round1(x * c - y * s), y: round1(x * s + y * c), dz: 0 }))
}

const round1 = (v: number) => Math.round(v * 100) / 100 + 0 // + 0 turns −0 into 0

/** Z offset of the section's tilt and wave tools at plan position (x, y), design mm. */
export function toolOffset(sec: LoftSection, x: number, y: number): number {
  let o = 0
  if (sec.tilt.deg !== 0) {
    const d = (sec.tilt.dir * Math.PI) / 180
    o += Math.tan((sec.tilt.deg * Math.PI) / 180) * (x * Math.cos(d) + y * Math.sin(d))
  }
  if (sec.wave.amp !== 0 && sec.wave.count > 0) o += sec.wave.amp * Math.cos(sec.wave.count * (Math.atan2(y, x) - (sec.wave.phase * Math.PI) / 180))
  return o
}

// --- Defaults and clamping ----------------------------------------------------------------------------------------

export function makeSection(z: number, shape: LoftShape, continuity: LoftContinuity): LoftSection {
  return { z, shape, points: shapePoints(shape, degreeFor(continuity)), tilt: { deg: 0, dir: 0 }, wave: { count: 2, amp: 0, phase: 0 } }
}

/** The starter: a flat circle on the bed, a wider one in the middle, a narrower saddle at the top. */
export function defaultLoft(): LoftData {
  const continuity: LoftContinuity = 2
  const circle = (dia: number): LoftShape => ({ kind: 'ellipse', w: dia, d: dia, rotate: 0 })
  const top = makeSection(200, circle(90), continuity)
  top.wave = { count: 2, amp: 5, phase: 0 }
  return { continuity, sections: [makeSection(0, circle(100), continuity), makeSection(100, circle(120), continuity), top] }
}

export const LOFT_LIMITS = { minSections: 2, maxSections: 12, minGap: 10, minPoints: 4, maxPoints: 32, maxDz: 150 }

const num = (v: unknown, lo: number, hi: number, fallback: number, int = false) => {
  let n = typeof v === 'number' ? v : Number(v)
  if (!Number.isFinite(n)) n = fallback
  if (int) n = Math.round(n)
  return Math.min(Math.max(n, lo), hi)
}

function sanitizeShape(s: Partial<LoftShape> & Record<string, unknown>): LoftShape {
  const w = num(s.w, 5, 2000, 100)
  const d = num(s.d, 5, 2000, w)
  const rotate = num(s.rotate, -360, 360, 0)
  switch (s.kind) {
    case 'polygon':
      return { kind: 'polygon', sides: num(s.sides, 3, 12, 6, true), w, d, rounding: num(s.rounding, 0, 1, 0.3), rotate }
    case 'squircle':
      return { kind: 'squircle', w, d, power: num(s.power, 2, 12, 4), rotate }
    case 'custom': {
      const from = s.from && typeof s.from === 'object' && (s.from as { kind?: string }).kind !== 'custom' ? sanitizeShape(s.from as never) : undefined
      return from ? { kind: 'custom', from: from as BaseLoftShape } : { kind: 'custom' }
    }
    default:
      return { kind: 'ellipse', w, d, rotate }
  }
}

/** Clamp a loaded loft to safe values; null if it is unusable. The first section is forced flat at z = 0. */
export function sanitizeLoft(raw: unknown): LoftData | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Partial<LoftData>
  const continuity = ([1, 2, 3] as const).includes(r.continuity as LoftContinuity) ? (r.continuity as LoftContinuity) : 2
  const L = LOFT_LIMITS
  const list = Array.isArray(r.sections) ? r.sections.filter((s) => s && typeof s === 'object').slice(0, L.maxSections) : []
  if (list.length < L.minSections) return null
  const sections = list
    .map((s) => {
      const shape = sanitizeShape((s.shape ?? {}) as never)
      let points: LoftPoint[] = Array.isArray(s.points)
        ? s.points
            .filter((q) => q && typeof q === 'object')
            .slice(0, L.maxPoints)
            .map((q) => ({ x: num(q.x, -2000, 2000, 0), y: num(q.y, -2000, 2000, 0), dz: num(q.dz, -L.maxDz, L.maxDz, 0) }))
        : []
      if (points.length < L.minPoints) {
        if (shape.kind === 'custom') return null
        points = shapePoints(shape, degreeFor(continuity))
      }
      const tilt = (s.tilt ?? {}) as Partial<LoftSection['tilt']>
      const wave = (s.wave ?? {}) as Partial<LoftSection['wave']>
      return {
        z: num(s.z, 0, 5000, 0),
        shape,
        points,
        tilt: { deg: num(tilt.deg, -60, 60, 0), dir: num(tilt.dir, -360, 360, 0) },
        wave: { count: num(wave.count, 0, 24, 2, true), amp: num(wave.amp, -L.maxDz, L.maxDz, 0), phase: num(wave.phase, -360, 360, 0) },
        ...(sanitizeSymmetry(s.symmetry) ? { symmetry: sanitizeSymmetry(s.symmetry) } : {}),
      } as LoftSection
    })
    .filter((s): s is LoftSection => s !== null)
    .sort((a, b) => a.z - b.z)
  if (sections.length < L.minSections) return null
  sections[0].z = 0
  sections[0].points = sections[0].points.map((q) => ({ ...q, dz: 0 }))
  sections[0].tilt = { deg: 0, dir: sections[0].tilt.dir }
  sections[0].wave = { ...sections[0].wave, amp: 0 }
  for (let i = 1; i < sections.length; i++) sections[i].z = Math.max(sections[i].z, sections[i - 1].z + L.minGap)
  return { continuity, sections }
}

// --- Polar form of a section ----------------------------------------------------------------------------------------

export interface PolarSection {
  /** Radius and Z offset at A evenly spaced angles from +X, anticlockwise, design mm. */
  r: Float64Array
  off: Float64Array
  /** False if a ray from the axis crosses the curve more than once (or the curve circles the wrong way round it). */
  starShaped: boolean
}

export function polarSection(sec: LoftSection, degree: number, A: number): PolarSection {
  const n = sec.points.length
  const S = Math.max(1024, n * 96)
  const raw = sampleClosed(sec.points, degree, S)
  // Anticlockwise order (positive area).
  let area = 0
  for (let i = 0; i < S; i++) {
    const [x0, y0] = raw[i]
    const [x1, y1] = raw[(i + 1) % S]
    area += x0 * y1 - x1 * y0
  }
  if (area < 0) raw.reverse()
  const phi = new Float64Array(S + 1)
  const rr = new Float64Array(S + 1)
  const oo = new Float64Array(S + 1)
  let starShaped = true
  for (let i = 0; i <= S; i++) {
    const [x, y, dz] = raw[i % S]
    let a = Math.atan2(y, x)
    if (i > 0) {
      while (a < phi[i - 1] - Math.PI) a += TAU
      while (a > phi[i - 1] + Math.PI) a -= TAU
      if (a <= phi[i - 1]) starShaped = false
    }
    // Once round: the curve must circle the axis exactly once.
    if (i === S && Math.abs(a - phi[0] - TAU) > 1e-6) starShaped = false
    phi[i] = i === S ? phi[0] + TAU : a
    rr[i] = Math.hypot(x, y)
    oo[i] = dz + toolOffset(sec, x, y)
  }
  const r = new Float64Array(A)
  const off = new Float64Array(A)
  for (let a = 0; a < A; a++) {
    let target = (a / A) * TAU
    target = phi[0] + ((((target - phi[0]) % TAU) + TAU) % TAU)
    // Binary search for phi[i] ≤ target < phi[i + 1].
    let lo = 0
    let hi = S
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (phi[mid] <= target) lo = mid
      else hi = mid
    }
    const f = phi[hi] > phi[lo] ? (target - phi[lo]) / (phi[hi] - phi[lo]) : 0
    r[a] = rr[lo] + (rr[hi] - rr[lo]) * f
    off[a] = oo[lo] + (oo[hi] - oo[lo]) * f
  }
  return { r, off, starShaped }
}

// --- Interpolating B-spline through the sections (Piegl & Tiller, global interpolation A9.1) -----------------------

function basisRow(U: number[], p: number, n: number, u: number): number[] {
  // All n basis functions N_{i,p}(u) by Cox–de Boor (n small).
  const row = new Array<number>(n).fill(0)
  const m = U.length - 1
  let N = new Array<number>(m).fill(0)
  for (let i = 0; i < m; i++) N[i] = (u >= U[i] && u < U[i + 1]) || (u === 1 && U[i] < 1 && U[i + 1] === 1) ? 1 : 0
  for (let q = 1; q <= p; q++) {
    const next = new Array<number>(m - q).fill(0)
    for (let i = 0; i < m - q; i++) {
      const a = U[i + q] - U[i] > 0 ? ((u - U[i]) / (U[i + q] - U[i])) * N[i] : 0
      const b = U[i + q + 1] - U[i + 1] > 0 ? ((U[i + q + 1] - u) / (U[i + q + 1] - U[i + 1])) * N[i + 1] : 0
      next[i] = a + b
    }
    N = next
  }
  for (let i = 0; i < n; i++) row[i] = N[i]
  return row
}

function invert(M: number[][]): number[][] {
  const n = M.length
  const A = M.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))])
  for (let c = 0; c < n; c++) {
    let piv = c
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r
    ;[A[c], A[piv]] = [A[piv], A[c]]
    const d = A[c][c] || 1e-12
    for (let j = 0; j < 2 * n; j++) A[c][j] /= d
    for (let r = 0; r < n; r++) {
      if (r === c) continue
      const f = A[r][c]
      if (f !== 0) for (let j = 0; j < 2 * n; j++) A[r][j] -= f * A[c][j]
    }
  }
  return A.map((row) => row.slice(n))
}

/**
 * Weights W[j][i] so that the interpolating curve through values v_i at parameters ts_i, evaluated at
 * t = j / J, is Σ_i W[j][i] · v_i. Degree `degree`, capped at (number of sections − 1).
 */
export function interpolationWeights(ts: number[], degree: number, J: number): Float64Array[] {
  const n = ts.length
  const p = Math.min(degree, n - 1)
  const U: number[] = []
  for (let i = 0; i <= p; i++) U.push(0)
  for (let j = 1; j <= n - p - 1; j++) {
    let s = 0
    for (let i = j; i < j + p; i++) s += ts[i]
    U.push(s / p)
  }
  for (let i = 0; i <= p; i++) U.push(1)
  const Minv = invert(ts.map((t) => basisRow(U, p, n, t)))
  const out: Float64Array[] = []
  for (let j = 0; j <= J; j++) {
    const B = basisRow(U, p, n, j / J)
    const w = new Float64Array(n)
    for (let i = 0; i < n; i++) {
      let s = 0
      for (let k = 0; k < n; k++) s += B[k] * Minv[k][i]
      w[i] = s
    }
    out.push(w)
  }
  return out
}

// --- The loft field ---------------------------------------------------------------------------------------------------

/** The lofted wall over (angle, t), in printed mm (shrinkage applied). */
export interface LoftField {
  /** Angles and t steps of the grids. */
  A: number
  J: number
  /** Untextured wall radius and height at angle index a, t index j: [a * (J + 1) + j]. */
  r: Float32Array
  z: Float32Array
  /** Section heights as t values (t_i = z_i / top section height). */
  ts: number[]
  rAt(theta: number, t: number): number
  zAt(theta: number, t: number): number
  /** The loft parameter where the wall at angle theta reaches height z (clamped to 0…1). */
  tAt(theta: number, z: number): number
  /** Height of the rim at angle theta. */
  topAt(theta: number): number
  maxTop: number
  minTop: number
  meanTop: number
  maxR: number
  minR: number
  /** Steepest overhang from vertical, degrees. */
  maxOverhang: number
  /** False if the height ever falls as t rises (layers would fold back). */
  monotonic: boolean
  /** Height (printed mm) of the first fold, if any. */
  foldZ: number | null
  /** Sections (index) that are not star-shaped about the axis. */
  badSections: number[]
}

export const LOFT_A = 720
export const LOFT_J = 400

// A few recent fields: the editor (design size) and the surface (printed size) both ask for one on every change.
const cache = new Map<string, LoftField>()

export function buildLoftField(loft: LoftData, scale: number): LoftField {
  const key = JSON.stringify(loft) + '|' + scale
  const hit = cache.get(key)
  if (hit) return hit
  const A = LOFT_A
  const J = LOFT_J
  const deg = degreeFor(loft.continuity)
  const secs = loft.sections
  const polar = secs.map((s) => polarSection(s, deg, A))
  const zTop = Math.max(secs[secs.length - 1].z, 1e-6)
  const ts = secs.map((s) => s.z / zTop)
  const W = interpolationWeights(ts, deg, J)
  const n = secs.length
  const r = new Float32Array(A * (J + 1))
  const z = new Float32Array(A * (J + 1))
  let maxR = 0
  let minR = Infinity
  let maxTop = 0
  let minTop = Infinity
  let sumTop = 0
  let monotonic = true
  let foldZ: number | null = null
  let maxOverhang = 0
  for (let a = 0; a < A; a++) {
    const base = a * (J + 1)
    for (let j = 0; j <= J; j++) {
      const w = W[j]
      let rv = 0
      let zv = 0
      for (let i = 0; i < n; i++) {
        rv += w[i] * polar[i].r[a]
        zv += w[i] * (secs[i].z + polar[i].off[a])
      }
      rv = Math.max(rv, 0.5) * scale
      zv = (j === 0 ? 0 : zv) * scale
      r[base + j] = rv
      z[base + j] = zv
      maxR = Math.max(maxR, rv)
      minR = Math.min(minR, rv)
      if (j > 0 && zv <= z[base + j - 1]) {
        if (monotonic || zv < (foldZ ?? Infinity)) foldZ = zv
        monotonic = false
      }
      if (j >= 4) {
        const dz = zv - z[base + j - 4]
        const dr = Math.abs(rv - r[base + j - 4])
        if (dz > 0) maxOverhang = Math.max(maxOverhang, (Math.atan2(dr, dz) * 180) / Math.PI)
      }
    }
    const top = z[base + J]
    maxTop = Math.max(maxTop, top)
    minTop = Math.min(minTop, top)
    sumTop += top
  }

  const col = (theta: number): [number, number, number] => {
    let f = ((theta / TAU) % 1) * A
    if (f < 0) f += A
    const a0 = Math.floor(f) % A
    return [a0, (a0 + 1) % A, f - Math.floor(f)]
  }
  const lookup = (g: Float32Array, theta: number, t: number) => {
    const [a0, a1, fa] = col(theta)
    const ft = Math.min(Math.max(t, 0), 1) * J
    const j0 = Math.min(Math.floor(ft), J - 1)
    const fj = ft - j0
    const v0 = g[a0 * (J + 1) + j0] * (1 - fj) + g[a0 * (J + 1) + j0 + 1] * fj
    const v1 = g[a1 * (J + 1) + j0] * (1 - fj) + g[a1 * (J + 1) + j0 + 1] * fj
    return v0 * (1 - fa) + v1 * fa
  }
  /** t where column a reaches height zz (binary search; the column rises with t when the loft is printable). */
  const colT = (a: number, zz: number) => {
    const base = a * (J + 1)
    if (zz <= z[base]) return 0
    if (zz >= z[base + J]) return 1
    let lo = 0
    let hi = J
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (z[base + mid] <= zz) lo = mid
      else hi = mid
    }
    const d = z[base + hi] - z[base + lo]
    return (lo + (d > 0 ? (zz - z[base + lo]) / d : 0)) / J
  }
  const field: LoftField = {
    A,
    J,
    r,
    z,
    ts,
    rAt: (theta, t) => lookup(r, theta, t),
    zAt: (theta, t) => lookup(z, theta, t),
    tAt: (theta, zz) => {
      const [a0, a1, fa] = col(theta)
      return colT(a0, zz) * (1 - fa) + colT(a1, zz) * fa
    },
    topAt: (theta) => lookup(z, theta, 1),
    maxTop,
    minTop,
    meanTop: sumTop / A,
    maxR,
    minR,
    maxOverhang,
    monotonic,
    foldZ,
    badSections: polar.flatMap((p, i) => (p.starShaped ? [] : [i])),
  }
  cache.set(key, field)
  if (cache.size > 4) cache.delete(cache.keys().next().value!)
  return field
}

// --- Editing helpers ------------------------------------------------------------------------------------------------

/** A section given a new shape: fresh control points, keeping their Z offsets when the count stays the same. */
export function reshape(sec: LoftSection, shape: LoftShape, continuity: LoftContinuity): LoftSection {
  if (shape.kind === 'custom') return { ...sec, shape }
  const pts = shapePoints(shape, degreeFor(continuity))
  const keep = pts.length === sec.points.length
  const points = pts.map((q, i) => ({ ...q, dz: keep ? sec.points[i].dz : 0 }))
  return { ...sec, shape, points: sec.symmetry ? symmetrize(points, sec.symmetry) : points }
}

/** Scale a loft: fz on heights (and Z offsets), fr across. */
export function scaleLoft(loft: LoftData, fz: number, fr: number): LoftData {
  return {
    ...loft,
    sections: loft.sections.map((s) => ({
      ...s,
      z: s.z * fz,
      shape: s.shape.kind === 'custom' ? s.shape : { ...s.shape, w: s.shape.w * fr, d: s.shape.d * fr },
      points: s.points.map((q) => ({ x: round1(q.x * fr), y: round1(q.y * fr), dz: round1(q.dz * fz) })),
      wave: { ...s.wave, amp: s.wave.amp * fz },
    })),
  }
}

/** Insert a control point at (x, y), between the two neighbouring points it sits nearest to. */
export function insertPoint(sec: LoftSection, x: number, y: number): { section: LoftSection; index: number } {
  const n = sec.points.length
  let best = 0
  let bestD = Infinity
  for (let i = 0; i < n; i++) {
    const a = sec.points[i]
    const b = sec.points[(i + 1) % n]
    const d = Math.hypot((a.x + b.x) / 2 - x, (a.y + b.y) / 2 - y)
    if (d < bestD) (bestD = d), (best = i)
  }
  const a = sec.points[best]
  const b = sec.points[(best + 1) % n]
  const points = [...sec.points]
  points.splice(best + 1, 0, { x: round1(x), y: round1(y), dz: round1((a.dz + b.dz) / 2) })
  return { section: { ...sec, shape: customOf(sec), points }, index: best + 1 }
}

/** A new section halfway between section i and the next (or above the top one). */
export function sectionAfter(loft: LoftData, i: number): LoftSection {
  const s = loft.sections[i]
  const next = loft.sections[i + 1]
  const z = next ? (s.z + next.z) / 2 : s.z + 50
  const copy: LoftSection = { ...s, z, points: s.points.map((q) => ({ ...q, dz: 0 })), tilt: { ...s.tilt, deg: 0 }, wave: { ...s.wave, amp: 0 } }
  if (s.shape.kind !== 'custom' && next && next.shape.kind !== 'custom') {
    const w = (s.shape.w + next.shape.w) / 2
    const d = (s.shape.d + next.shape.d) / 2
    return reshape(copy, { ...s.shape, w, d }, loft.continuity)
  }
  return copy
}

/** The shape a section becomes when its points are edited by hand: custom, remembering where it started. */
export function customOf(sec: LoftSection): LoftShape {
  return sec.shape.kind === 'custom' ? sec.shape : { kind: 'custom', from: sec.shape }
}

/** The shape a section was made from: its own, the one it was edited from, or else an ellipse of its extent. */
export function baseShape(sec: LoftSection): BaseLoftShape {
  if (sec.shape.kind !== 'custom') return sec.shape
  if (sec.shape.from) return sec.shape.from
  const xs = sec.points.map((q) => q.x)
  const ys = sec.points.map((q) => q.y)
  return { kind: 'ellipse', w: Math.round(Math.max(...xs) - Math.min(...xs)) || 100, d: Math.round(Math.max(...ys) - Math.min(...ys)) || 100, rotate: 0 }
}

/** Reset the shape: control points back to the shape the section was made from (their height offsets kept). */
export function resetShape(sec: LoftSection, continuity: LoftContinuity): LoftSection {
  return reshape(sec, baseShape(sec), continuity)
}

/** Reset the heights: no hand-dragged offsets, no tilt, no wave; the section lies flat at its height. */
export function resetHeights(sec: LoftSection): LoftSection {
  return { ...sec, points: sec.points.map((q) => ({ ...q, dz: 0 })), tilt: { ...sec.tilt, deg: 0 }, wave: { ...sec.wave, amp: 0 } }
}

export const isFlat = (sec: LoftSection) => sec.tilt.deg === 0 && sec.wave.amp === 0 && sec.points.every((q) => q.dz === 0)

// --- Symmetry ---------------------------------------------------------------------------------------------------------

export function sanitizeSymmetry(raw: unknown): LoftSymmetry | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as Partial<LoftSymmetry>
  const order = num(r.order, 1, 12, 1, true)
  const mirror = r.mirror === true
  const angle = Math.round(num(r.angle, -3600, 3600, 0) * 100) / 100
  if (order === 1 && !mirror) return undefined
  return angle ? { order, mirror, angle: ((angle % 360) + 360) % 360 } : { order, mirror }
}

const ANG_TOL = 1e-3 // radians: points this close to a slice edge count as on it

/** Width of the fundamental slice: a full repeat, or half of one when mirrored. */
export const sliceAngle = (s: LoftSymmetry) => TAU / s.order / (s.mirror ? 2 : 1)
/** The pattern's turn, radians. */
export const symTurn = (s: LoftSymmetry) => ((s.angle ?? 0) * Math.PI) / 180

/** Which copy a point is (repeat k, mirrored or not), and where it sits in the fundamental slice. */
function toSlice(p: LoftPoint, s: LoftSymmetry): { q: LoftPoint; k: number; m: boolean } {
  const rep = TAU / s.order
  let a = Math.atan2(p.y, p.x) - symTurn(s)
  a = ((a % TAU) + TAU + ANG_TOL) % TAU - ANG_TOL
  const r = Math.hypot(p.x, p.y)
  const k = Math.min(Math.floor((a + ANG_TOL) / rep), s.order - 1)
  let b = a - k * rep
  let m = false
  if (s.mirror && b > rep / 2 + ANG_TOL) {
    b = rep - b
    m = true
  }
  return { q: { x: r * Math.cos(b), y: r * Math.sin(b), dz: p.dz }, k, m }
}

/** The copy (k, m) of a point given in the fundamental slice. */
function fromSlice(q: LoftPoint, k: number, m: boolean, s: LoftSymmetry): LoftPoint {
  const rep = TAU / s.order
  let b = Math.atan2(q.y, q.x)
  if (m) b = rep - b
  const a = b + k * rep + symTurn(s)
  const r = Math.hypot(q.x, q.y)
  return { x: round1(r * Math.cos(a)), y: round1(r * Math.sin(a)), dz: q.dz }
}

/** Within this distance of a mirror line a seed snaps onto it (so it stays one point, not a close pair). */
const SNAP_MM = 2

/** Keep a seed inside the fundamental slice (its angle clamped to the slice's edges, snapping onto mirror lines). */
function clampSeed(q: LoftPoint, s: LoftSymmetry): LoftPoint {
  const r = Math.hypot(q.x, q.y)
  const lo = 0
  const hi = s.mirror ? sliceAngle(s) : sliceAngle(s) - 0.02
  let b = Math.min(Math.max(Math.atan2(q.y, q.x), lo), hi)
  if (s.mirror) {
    const snap = SNAP_MM / Math.max(r, 1e-6)
    if (b < snap) b = 0
    else if (hi - b < snap) b = hi
  }
  return { x: r * Math.cos(b), y: r * Math.sin(b), dz: q.dz }
}

/** All the copies of the seeds, without duplicates (points on a mirror line are their own reflection), by angle. */
export function expandSeeds(seeds: LoftPoint[], s: LoftSymmetry): LoftPoint[] {
  const out: LoftPoint[] = []
  for (let k = 0; k < s.order; k++)
    for (const m of s.mirror ? [false, true] : [false])
      for (const q of seeds) {
        const p = fromSlice(q, k, m, s)
        if (!out.some((o) => Math.hypot(o.x - p.x, o.y - p.y) < 1)) out.push(p)
      }
  const ang = (p: LoftPoint) => (((Math.atan2(p.y, p.x) % TAU) + TAU + ANG_TOL) % TAU) - ANG_TOL
  return out.sort((a, b) => ang(a) - ang(b))
}

/** The seeds of a symmetric point set: the points in the fundamental slice. */
export function seedsOf(points: LoftPoint[], s: LoftSymmetry): LoftPoint[] {
  const S = sliceAngle(s)
  return points
    .filter((p) => {
      const a = (((Math.atan2(p.y, p.x) - symTurn(s)) % TAU + TAU + ANG_TOL) % TAU) - ANG_TOL
      return a >= -ANG_TOL && (s.mirror ? a <= S + ANG_TOL : a < S - ANG_TOL)
    })
    .map((p) => toSlice(p, s).q)
    .sort((a, b) => Math.atan2(a.y, a.x) - Math.atan2(b.y, b.x))
}

/**
 * Make a point set symmetric: keep the points in the first slice and copy them round. With none there, the point
 * nearest the slice is folded into it. Seeds are thinned if the copies would pass the point limit.
 */
export function symmetrize(points: LoftPoint[], s: LoftSymmetry): LoftPoint[] {
  let seeds = seedsOf(points, s)
  if (seeds.length === 0 && points.length) seeds = [clampSeed(toSlice(points[0], s).q, s)]
  let out = expandSeeds(seeds, s)
  while (out.length > LOFT_LIMITS.maxPoints && seeds.length > 1) {
    seeds = seeds.filter((_, i) => i % 2 === 0)
    out = expandSeeds(seeds, s)
  }
  // Too few to make a closed curve: add the slice's middle, at the mean radius.
  if (out.length < LOFT_LIMITS.minPoints && seeds.length) {
    const r = seeds.reduce((t, q) => t + Math.hypot(q.x, q.y), 0) / seeds.length
    const b = sliceAngle(s) / 2
    seeds = [...seeds, { x: r * Math.cos(b), y: r * Math.sin(b), dz: seeds[0].dz }]
    out = expandSeeds(seeds, s)
  }
  return out
}

/** The seed index that point i is a copy of, and which copy it is. */
function seedFor(points: LoftPoint[], i: number, s: LoftSymmetry) {
  const seeds = seedsOf(points, s)
  const { q, k, m } = toSlice(points[i], s)
  let best = 0
  let bestD = Infinity
  seeds.forEach((sd, j) => {
    const d = Math.hypot(sd.x - q.x, sd.y - q.y)
    if (d < bestD) (bestD = d), (best = j)
  })
  return { seeds, j: best, k, m }
}

/** Points that are copies of point i (i included). */
export function linkedPoints(points: LoftPoint[], i: number, s: LoftSymmetry): number[] {
  const { q } = toSlice(points[i], s)
  return points.flatMap((p, j) => {
    const t = toSlice(p, s).q
    return Math.hypot(t.x - q.x, t.y - q.y) < 0.6 ? [j] : []
  })
}

/** The seed point i would have if it were moved to p (undoing its copy transform), kept in the slice. */
function seedOfMoved(p: LoftPoint, k: number, m: boolean, s: LoftSymmetry): LoftPoint {
  const rep = TAU / s.order
  let b = Math.atan2(p.y, p.x) - symTurn(s) - k * rep
  if (m) b = rep - b
  const r = Math.hypot(p.x, p.y)
  return clampSeed({ x: r * Math.cos(b), y: r * Math.sin(b), dz: p.dz }, s)
}

/**
 * Move several points of a symmetric set at once: each move sets its point's seed (the first move of a group of
 * copies wins), then the copies are rebuilt.
 */
export function symApply(points: LoftPoint[], moves: { i: number; p: LoftPoint }[], s: LoftSymmetry): LoftPoint[] {
  const seeds = seedsOf(points, s)
  const next = [...seeds]
  const done = new Set<number>()
  for (const { i, p } of moves) {
    const { j, k, m } = seedFor(points, i, s)
    if (done.has(j)) continue
    done.add(j)
    next[j] = seedOfMoved(p, k, m, s)
  }
  return expandSeeds(next, s)
}

/** Index of the point nearest (x, y). */
export function nearestPoint(points: LoftPoint[], x: number, y: number): number {
  let index = 0
  let bestD = Infinity
  points.forEach((q, n) => {
    const d = Math.hypot(q.x - x, q.y - y)
    if (d < bestD) (bestD = d), (index = n)
  })
  return index
}

/** Move point i to p (plan position and height offset); every copy follows. Returns the new points and i's new index. */
export function symMove(points: LoftPoint[], i: number, p: LoftPoint, s: LoftSymmetry): { points: LoftPoint[]; index: number } {
  const { k, m } = seedFor(points, i, s)
  const out = symApply(points, [{ i, p }], s)
  const target = fromSlice(seedOfMoved(p, k, m, s), k, m, s)
  return { points: out, index: nearestPoint(out, target.x, target.y) }
}

/** Add a point (and its copies) at plan position (x, y) with height offset dz; null if over the point limit. */
export function symInsert(points: LoftPoint[], x: number, y: number, dz: number, s: LoftSymmetry): LoftPoint[] | null {
  const seed = clampSeed(toSlice({ x, y, dz }, s).q, s)
  const out = expandSeeds([...seedsOf(points, s), seed], s)
  return out.length > LOFT_LIMITS.maxPoints ? null : out
}

/** Remove point i and its copies; null if that would leave too few points. */
export function symDelete(points: LoftPoint[], i: number, s: LoftSymmetry): LoftPoint[] | null {
  const { seeds, j } = seedFor(points, i, s)
  if (seeds.length <= 1) return null
  const out = expandSeeds(seeds.filter((_, n) => n !== j), s)
  return out.length < LOFT_LIMITS.minPoints ? null : out
}
