import type { MeshData } from '../core/types'

/** A triangle soup: 9 floats per triangle (non-indexed). */
export interface RawMesh {
  name: string
  triangles: Float32Array
}

export type UpAxis = 'z' | 'y'

export interface MeshOptions {
  up: UpAxis
  /** Multiplier from file units to mm. */
  scale: number
}

export const UNITS: { label: string; scale: number }[] = [
  { label: 'mm', scale: 1 },
  { label: 'cm', scale: 10 },
  { label: 'm', scale: 1000 },
  { label: 'inch', scale: 25.4 },
]

function toSoup(pos: ArrayLike<number>, index?: ArrayLike<number> | null): Float32Array {
  if (!index) return Float32Array.from(pos)
  const out = new Float32Array(index.length * 3)
  for (let i = 0; i < index.length; i++) {
    const v = index[i] * 3
    out[i * 3] = pos[v]
    out[i * 3 + 1] = pos[v + 1]
    out[i * 3 + 2] = pos[v + 2]
  }
  return out
}

export async function parseStl(buffer: ArrayBuffer, name: string): Promise<RawMesh> {
  const { STLLoader } = await import('three/examples/jsm/loaders/STLLoader.js')
  const geo = new STLLoader().parse(buffer)
  const pos = geo.getAttribute('position').array as Float32Array
  return { name, triangles: toSoup(pos, geo.getIndex()?.array) }
}

let occtPromise: Promise<any> | null = null
async function loadOcct(): Promise<any> {
  if (!occtPromise) {
    occtPromise = (async () => {
      const [{ default: jsUrl }, { default: wasmUrl }] = await Promise.all([
        import('occt-import-js/dist/occt-import-js.js?url'),
        import('occt-import-js/dist/occt-import-js.wasm?url'),
      ])
      const w = window as unknown as { occtimportjs?: (o: object) => Promise<any> }
      if (!w.occtimportjs) {
        await new Promise<void>((resolve, reject) => {
          const s = document.createElement('script')
          s.src = jsUrl
          s.onload = () => resolve()
          s.onerror = () => reject(new Error('Could not load the STEP importer.'))
          document.head.appendChild(s)
        })
      }
      return w.occtimportjs!({ locateFile: () => wasmUrl })
    })()
    occtPromise.catch(() => (occtPromise = null))
  }
  return occtPromise
}

export async function parseStep(buffer: ArrayBuffer, name: string): Promise<RawMesh> {
  const occt = await loadOcct()
  const res = occt.ReadStepFile(new Uint8Array(buffer), { linearUnit: 'millimeter', linearDeflectionType: 'bounding_box_ratio', linearDeflection: 0.001, angularDeflection: 0.3 })
  if (!res?.success || !res.meshes?.length) throw new Error('Could not read the STEP file (no solid or surface found).')
  const parts = res.meshes.map((m: any) => toSoup(m.attributes.position.array, m.index?.array))
  const total = parts.reduce((s: number, p: Float32Array) => s + p.length, 0)
  const tri = new Float32Array(total)
  let o = 0
  for (const p of parts) {
    tri.set(p, o)
    o += p.length
  }
  return { name, triangles: tri }
}

/** Transform to Z-up mm, centred on the XY bounding-box centre, standing on z = 0. */
export function placeMesh(raw: RawMesh, opts: MeshOptions): { tri: Float32Array; size: [number, number, number] } {
  const src = raw.triangles
  const tri = new Float32Array(src.length)
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity
  for (let i = 0; i < src.length; i += 3) {
    let x = src[i], y = src[i + 1], z = src[i + 2]
    if (opts.up === 'y') [y, z] = [-z, y]
    x *= opts.scale
    y *= opts.scale
    z *= opts.scale
    tri[i] = x
    tri[i + 1] = y
    tri[i + 2] = z
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z)
  }
  const cx = (x0 + x1) / 2
  const cy = (y0 + y1) / 2
  for (let i = 0; i < tri.length; i += 3) {
    tri[i] -= cx
    tri[i + 1] -= cy
    tri[i + 2] -= z0
  }
  return { tri, size: [x1 - x0, y1 - y0, z1 - z0] }
}

/** Guess the up axis: vases are usually taller than wide, and STEP/CAD files are usually Z-up. */
export function guessUp(raw: RawMesh): UpAxis {
  const s = raw.triangles
  let y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity, x0 = Infinity, x1 = -Infinity
  for (let i = 0; i < s.length; i += 3) {
    x0 = Math.min(x0, s[i]); x1 = Math.max(x1, s[i])
    y0 = Math.min(y0, s[i + 1]); y1 = Math.max(y1, s[i + 1])
    z0 = Math.min(z0, s[i + 2]); z1 = Math.max(z1, s[i + 2])
  }
  const zSpan = z1 - z0
  const ySpan = y1 - y0
  const xSpan = x1 - x0
  return ySpan > zSpan * 1.3 && ySpan > xSpan * 1.3 ? 'y' : 'z'
}

/**
 * Slice the placed mesh at evenly spaced heights and record, for each of `thetaSteps` angles,
 * the outermost wall radius about the vertical axis.
 */
export function resampleMesh(
  tri: Float32Array,
  height: number,
  thetaSteps = 360,
  zSteps = Math.min(600, Math.max(40, Math.ceil(height))),
): { grid: Float32Array; warnings: string[] } {
  const warnings: string[] = []
  const rows = zSteps + 1
  const grid = new Float32Array(rows * thetaSteps)
  const dz = height / zSteps
  const eps = Math.max(height * 1e-5, 1e-4)
  const TAU = Math.PI * 2
  const dA = TAU / thetaSteps

  const hit = (row: number, ax: number, ay: number, bx: number, by: number) => {
    // Rays from the axis across the segment's angular span.
    let a0 = Math.atan2(ay, ax)
    let a1 = Math.atan2(by, bx)
    let span = a1 - a0
    if (span > Math.PI) span -= TAU
    if (span < -Math.PI) span += TAU
    if (span < 0) {
      ;[ax, ay, bx, by] = [bx, by, ax, ay]
      a0 = a1
      span = -span
    }
    const k0 = Math.ceil(a0 / dA - 1e-9)
    const k1 = Math.floor((a0 + span) / dA + 1e-9)
    const ex = bx - ax
    const ey = by - ay
    for (let k = k0; k <= k1; k++) {
      const a = k * dA
      const dx = Math.cos(a)
      const dy = Math.sin(a)
      const den = dx * ey - dy * ex
      if (Math.abs(den) < 1e-12) continue
      const t = (ax * ey - ay * ex) / den
      if (t <= 0) continue
      const idx = row * thetaSteps + (((k % thetaSteps) + thetaSteps) % thetaSteps)
      if (t > grid[idx]) grid[idx] = t
    }
  }

  for (let i = 0; i < tri.length; i += 9) {
    const z0 = tri[i + 2], z1 = tri[i + 5], z2 = tri[i + 8]
    const lo = Math.min(z0, z1, z2)
    const hi = Math.max(z0, z1, z2)
    if (hi - lo < 1e-9) continue
    const j0 = Math.max(0, Math.ceil(lo / dz) - 1)
    const j1 = Math.min(zSteps, Math.floor(hi / dz))
    for (let j = j0; j <= j1; j++) {
      // Offset the slice plane slightly so it never passes exactly through mesh vertices.
      const z = Math.min(Math.max(j * dz + dz * 0.00137, eps), height - eps)
      const pts: number[] = []
      for (let e = 0; e < 3; e++) {
        const p = i + e * 3
        const q = i + ((e + 1) % 3) * 3
        const pz = tri[p + 2]
        const qz = tri[q + 2]
        if ((pz - z) * (qz - z) < 0) {
          const t = (z - pz) / (qz - pz)
          pts.push(tri[p] + t * (tri[q] - tri[p]), tri[p + 1] + t * (tri[q + 1] - tri[p + 1]))
        }
      }
      if (pts.length >= 4) hit(j, pts[0], pts[1], pts[2], pts[3])
    }
  }

  // Fill gaps: within a row from angular neighbours, then empty rows from the nearest filled row.
  let emptyRows = 0
  const rowFilled = new Array<boolean>(rows).fill(false)
  for (let j = 0; j < rows; j++) {
    const o = j * thetaSteps
    let any = false
    for (let k = 0; k < thetaSteps; k++) if (grid[o + k] > 0) any = true
    if (!any) {
      emptyRows++
      continue
    }
    rowFilled[j] = true
    for (let pass = 0; pass < 3; pass++)
      for (let k = 0; k < thetaSteps; k++) {
        if (grid[o + k] > 0) continue
        let l = 1
        while (l < thetaSteps && grid[o + ((k - l + thetaSteps) % thetaSteps)] <= 0) l++
        let r = 1
        while (r < thetaSteps && grid[o + ((k + r) % thetaSteps)] <= 0) r++
        const a = grid[o + ((k - l + thetaSteps) % thetaSteps)]
        const b = grid[o + ((k + r) % thetaSteps)]
        grid[o + k] = (a * r + b * l) / (l + r)
      }
  }
  if (emptyRows === rows) throw new Error('The model has no walls to slice.')
  for (let j = 0; j < rows; j++) {
    if (rowFilled[j]) continue
    let d = 1
    while (!(j - d >= 0 && rowFilled[j - d]) && !(j + d < rows && rowFilled[j + d])) d++
    const src = j - d >= 0 && rowFilled[j - d] ? j - d : j + d
    grid.copyWithin(j * thetaSteps, src * thetaSteps, (src + 1) * thetaSteps)
  }
  if (emptyRows > rows * 0.05) warnings.push('Some heights had no wall and were filled in from neighbouring layers.')
  return { grid, warnings }
}

export function encodeGrid(grid: Float32Array): string {
  const bytes = new Uint8Array(grid.buffer, grid.byteOffset, grid.byteLength)
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

export function decodeGrid(b64: string): Float32Array {
  const s = atob(b64)
  const bytes = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i)
  return new Float32Array(bytes.buffer)
}

export function buildMeshData(raw: RawMesh, opts: MeshOptions): { mesh: MeshData; warnings: string[] } {
  const { tri, size } = placeMesh(raw, opts)
  const height = size[2]
  if (!(height > 1)) throw new Error('The model is flat — check the up axis and units.')
  const thetaSteps = 360
  const zSteps = Math.min(600, Math.max(40, Math.ceil(height)))
  const { grid, warnings } = resampleMesh(tri, height, thetaSteps, zSteps)
  return {
    mesh: { name: raw.name, height: Math.round(height * 1000) / 1000, thetaSteps, zSteps, radii: encodeGrid(grid) },
    warnings,
  }
}
