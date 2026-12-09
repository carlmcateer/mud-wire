import { sampleNurbs } from './nurbs'
import type { ControlPoint } from './types'

/** The profile curve sampled into a radius-by-height lookup table. */
export interface ProfileLUT {
  z: Float64Array
  r: Float64Array
  /** Raw curve samples in curve order (for drawing). */
  curve: [number, number][]
  height: number
  maxR: number
  minR: number
  /** False if the curve folds back on itself in Z (cannot be printed as a spiral). */
  monotonic: boolean
  /** Steepest overhang from vertical, degrees. */
  maxOverhang: number
}

export function buildProfile(points: ControlPoint[], samples = 800): ProfileLUT {
  const curve = sampleNurbs(
    points.map((p) => ({ x: p.r, y: p.z, w: p.w > 0 ? p.w : 1 })),
    samples,
  )
  let monotonic = true
  let maxOverhang = 0
  for (let i = 1; i < curve.length; i++) {
    const dz = curve[i][1] - curve[i - 1][1]
    const dr = curve[i][0] - curve[i - 1][0]
    if (dz < -1e-6) monotonic = false
    if (Math.hypot(dz, dr) > 1e-6) {
      const ang = (Math.atan2(Math.abs(dr), Math.max(dz, 0)) * 180) / Math.PI
      if (dz > 0 || Math.abs(dr) > 1e-6) maxOverhang = Math.max(maxOverhang, ang)
    }
  }
  const sorted = monotonic ? curve : [...curve].sort((a, b) => a[1] - b[1])
  const z = new Float64Array(sorted.length)
  const r = new Float64Array(sorted.length)
  let maxR = 0
  let minR = Infinity
  let height = 0
  sorted.forEach(([rr, zz], i) => {
    z[i] = zz
    r[i] = rr
    maxR = Math.max(maxR, rr)
    minR = Math.min(minR, rr)
    height = Math.max(height, zz)
  })
  return { z, r, curve, height, maxR, minR, monotonic, maxOverhang }
}

/** Profile radius at height z (linear interpolation; clamps outside the curve). */
export function radiusAt(lut: ProfileLUT, z: number): number {
  const Z = lut.z
  const n = Z.length
  if (n === 0) return 0
  if (z <= Z[0]) return lut.r[0]
  if (z >= Z[n - 1]) return lut.r[n - 1]
  let lo = 0
  let hi = n - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (Z[mid] <= z) lo = mid
    else hi = mid
  }
  const span = Z[hi] - Z[lo]
  const t = span > 0 ? (z - Z[lo]) / span : 0
  return lut.r[lo] + t * (lut.r[hi] - lut.r[lo])
}
