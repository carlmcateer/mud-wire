import { buildProfile, radiusAt, type ProfileLUT } from './profile'
import { sectionRadius } from './outline'
import { textureOffset } from './textures'
import { decodeGrid } from '../import/mesh'
import { buildLoftField, type LoftField } from './loft'
import type { MeshData, Project, TwistEasing } from './types'

/** The vase wall as printed: radius as a function of angle and print height. */
export interface Surface {
  source: Project['design']['source']
  lut: ProfileLUT
  /** Shrinkage scale factor applied to design dimensions. */
  scale: number
  /** Printed height, mm. */
  height: number
  /** Largest / smallest untextured wall radius, printed mm. */
  maxR: number
  minR: number
  /** Steepest overhang from vertical, degrees. */
  maxOverhang: number
  /** False if the form cannot be printed as a single spiral (profile folds back). */
  monotonic: boolean
  /** Untextured outer silhouette (max radius over angle) at design height zd, design mm. */
  silhouette(zd: number): number
  /** Wall centre-line radius (mm) at angle theta (rad) and print height z (mm). */
  radius(theta: number, z: number): number
  /** The same without surface texture (smooth form), mm. */
  plain(theta: number, z: number): number
  /** How far the form is turned at print height z, radians (0 without twist). */
  twistAt(z: number): number
  /** Height of the rim at angle theta, printed mm (the same all round unless the form is a non-planar loft). */
  topAt(theta: number): number
  /** Non-planar loft only: the loft over (angle, t), printed mm. */
  loft?: LoftField
  /** Non-planar loft only: textured wall radius at angle theta and loft parameter t; `layer` counts laps. */
  loftRadius?(theta: number, t: number, layer: number): number
}

interface MeshGrid {
  data: MeshData
  grid: Float32Array
  rowMax: Float32Array
  maxR: number
  minR: number
  maxOverhang: number
  /** Radial scale (MeshData.scaleR). */
  sR: number
}

let meshCache: MeshGrid | null = null
function meshGrid(m: MeshData): MeshGrid {
  const sR = m.scaleR ?? 1
  if (meshCache && meshCache.data.radii === m.radii && meshCache.data.height === m.height && meshCache.sR === sR) return meshCache
  const grid = decodeGrid(m.radii)
  const T = m.thetaSteps
  const rows = m.zSteps + 1
  const rowMax = new Float32Array(rows)
  let maxR = 0
  let minR = Infinity
  let maxOverhang = 0
  const dz = m.height / m.zSteps
  for (let j = 0; j < rows; j++) {
    for (let k = 0; k < T; k++) {
      const r = grid[j * T + k] * sR
      rowMax[j] = Math.max(rowMax[j], r)
      maxR = Math.max(maxR, r)
      minR = Math.min(minR, r)
      // Overhang measured over ~3 mm of height to ignore facet noise.
      const step = Math.max(1, Math.round(3 / dz))
      if (j >= step) {
        const dr = Math.abs(r - grid[(j - step) * T + k] * sR)
        maxOverhang = Math.max(maxOverhang, (Math.atan2(dr, dz * step) * 180) / Math.PI)
      }
    }
  }
  meshCache = { data: m, grid, rowMax, maxR, minR, maxOverhang, sR }
  return meshCache
}

function meshLookup(g: MeshGrid, theta: number, zd: number): number {
  const { thetaSteps: T, zSteps, height } = g.data
  let f = ((theta / (Math.PI * 2)) % 1) * T
  if (f < 0) f += T
  const k = Math.floor(f)
  const tk = f - k
  const fz = Math.min(Math.max(zd / height, 0), 1) * zSteps
  const j = Math.min(Math.floor(fz), zSteps - 1)
  const tj = fz - j
  const G = g.grid
  const a = G[j * T + (k % T)] * (1 - tk) + G[j * T + ((k + 1) % T)] * tk
  const b = G[(j + 1) * T + (k % T)] * (1 - tk) + G[(j + 1) * T + ((k + 1) % T)] * tk
  return (a * (1 - tj) + b * tj) * g.sR
}

/** Twist easing: fraction of the total twist reached at fraction u (0…1) of the height. */
export function twistEase(e: TwistEasing): (u: number) => number {
  switch (e) {
    case 'easeIn':
      return (u) => u * u
    case 'easeOut':
      return (u) => 1 - (1 - u) * (1 - u)
    case 'easeInOut':
      return (u) => u * u * (3 - 2 * u)
    default:
      return (u) => u
  }
}

/**
 * Steepest overhang (degrees from vertical) of a twisted non-round form, sampled on a coarse grid:
 * twisting a shape with corners makes the wall slide sideways as it rises.
 */
function twistedOverhang(r: (theta: number, zd: number) => number, height: number, untwisted: number): number {
  const T = 144
  const step = Math.max(3, height / 120)
  let worst = untwisted
  for (let z = step; z <= height + 1e-6; z += step)
    for (let k = 0; k < T; k++) {
      const th = (k / T) * Math.PI * 2
      const dr = Math.abs(r(th, z) - r(th, z - step))
      worst = Math.max(worst, (Math.atan2(dr, step) * 180) / Math.PI)
    }
  return worst
}

export function makeSurface(project: Project, lut = buildProfile(project.design.points)): Surface {
  const { design, print } = project
  const s = Math.min(Math.max(design.shrinkage, 0), 50) / 100
  const scale = 1 / (1 - s)
  const h = Math.max(print.layerHeight, 0.05)
  const minWall = Math.max(print.nozzle / 2, 0.5)
  const tex = design.texture
  // Texture features (bubbles, image tiles) are sized on the widest lap so they close evenly round the vase.
  const meshG = design.source === 'mesh' && design.mesh ? meshGrid(design.mesh) : null
  const texHeight = meshG ? meshG.data.height : lut.height
  const texCirc = Math.PI * 2 * Math.max(meshG ? meshG.maxR : lut.maxR, 1)
  // Twist: the form and the texture are turned by tw(z) at height z; attractors stay where they were placed.
  const twistRad = ((design.twist?.degrees ?? 0) * Math.PI) / 180
  const ease = twistEase(design.twist?.easing ?? 'linear')
  const tw = (z: number) => (twistRad === 0 ? 0 : twistRad * ease(Math.min(Math.max(z / scale / Math.max(texHeight, 1e-6), 0), 1)))
  const finish = (r: number, theta: number, z: number) =>
    Math.max(
      (r + textureOffset(tex, theta - tw(z), { z: z / scale, layer: z / h, height: texHeight, circumference: texCirc, worldTheta: theta, r })) * scale,
      minWall,
    )
  const smooth = (r: number) => Math.max(r * scale, minWall)

  if (design.source === 'loft' && design.loft) {
    const F = buildLoftField(design.loft, scale)
    const height = F.maxTop
    const tHeight = height / scale
    const circ = (Math.PI * 2 * F.maxR) / scale
    // Attractors are placed on a revolved profile, so they are left out here (no `r` in the context).
    const textured = (rPrint: number, theta: number, z: number, layer: number) =>
      Math.max((rPrint / scale + textureOffset(tex, theta, { z: z / scale, layer, height: tHeight, circumference: circ })) * scale, minWall)
    const plainAt = (theta: number, z: number) => Math.max(F.rAt(theta, F.tAt(theta, z)), minWall)
    // Silhouette (widest radius over angle) on 200 rows up the height, design mm.
    const ROWS = 200
    const sil = new Float64Array(ROWS + 1)
    for (let k = 0; k <= ROWS; k++) {
      const z = (k / ROWS) * height
      let m = 0
      for (let a = 0; a < 180; a++) {
        const th = (a / 180) * Math.PI * 2
        if (z <= F.topAt(th) + 1e-6) m = Math.max(m, plainAt(th, z))
      }
      sil[k] = m / scale
    }
    return {
      source: 'loft',
      lut,
      scale,
      height,
      maxR: F.maxR,
      minR: F.minR,
      maxOverhang: F.maxOverhang,
      monotonic: F.monotonic && F.badSections.length === 0,
      silhouette: (zd) => {
        const f = Math.min(Math.max(zd / Math.max(tHeight, 1e-6), 0), 1) * ROWS
        const k = Math.min(Math.floor(f), ROWS - 1)
        return sil[k] + (sil[k + 1] - sil[k]) * (f - k)
      },
      radius: (theta, z) => textured(F.rAt(theta, F.tAt(theta, z)), theta, z, z / h),
      plain: plainAt,
      twistAt: () => 0,
      topAt: F.topAt,
      loft: F,
      loftRadius: (theta, t, layer) => textured(F.rAt(theta, t), theta, F.zAt(theta, t), layer),
    }
  }

  if (meshG) {
    const g = meshG
    const mesh = g.data
    const height = mesh.height
    return {
      source: 'mesh',
      lut,
      scale,
      height: height * scale,
      maxR: g.maxR * scale,
      minR: g.minR * scale,
      maxOverhang: twistRad === 0 ? g.maxOverhang : twistedOverhang((th, zd) => meshLookup(g, th - tw(zd * scale), zd), height, g.maxOverhang),
      monotonic: true,
      silhouette: (zd) => {
        const fz = Math.min(Math.max(zd / height, 0), 1) * mesh.zSteps
        const j = Math.min(Math.floor(fz), mesh.zSteps - 1)
        const t = fz - j
        return g.rowMax[j] * (1 - t) + g.rowMax[j + 1] * t
      },
      radius: (theta, z) => finish(meshLookup(g, theta - tw(z), z / scale), theta, z),
      plain: (theta, z) => smooth(meshLookup(g, theta - tw(z), z / scale)),
      twistAt: tw,
      topAt: () => height * scale,
    }
  }

  if (design.source === 'section' && design.section) {
    const radii = design.section.radii
    const minSec = Math.min(...radii)
    return {
      source: 'section',
      lut,
      scale,
      height: lut.height * scale,
      maxR: lut.maxR * scale,
      minR: lut.minR * minSec * scale,
      maxOverhang:
        twistRad === 0
          ? lut.maxOverhang
          : twistedOverhang((th, zd) => radiusAt(lut, zd) * sectionRadius(radii, th - tw(zd * scale)), lut.height, lut.maxOverhang),
      monotonic: lut.monotonic,
      silhouette: (zd) => radiusAt(lut, zd),
      radius: (theta, z) => finish(radiusAt(lut, z / scale) * sectionRadius(radii, theta - tw(z)), theta, z),
      plain: (theta, z) => smooth(radiusAt(lut, z / scale) * sectionRadius(radii, theta - tw(z))),
      twistAt: tw,
      topAt: () => lut.height * scale,
    }
  }

  return {
    source: 'revolve',
    lut,
    scale,
    height: lut.height * scale,
    maxR: lut.maxR * scale,
    minR: lut.minR * scale,
    maxOverhang: lut.maxOverhang,
    monotonic: lut.monotonic,
    silhouette: (zd) => radiusAt(lut, zd),
    radius: (theta, z) => finish(radiusAt(lut, z / scale), theta, z),
    plain: (_theta, z) => smooth(radiusAt(lut, z / scale)),
    twistAt: tw,
    topAt: () => lut.height * scale,
  }
}
