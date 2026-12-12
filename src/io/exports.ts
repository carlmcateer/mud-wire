import { BEAD_SIDES, buildBead } from '../core/bead'
import { gcodeFileName } from '../core/gcode'
import type { Surface } from '../core/surface'
import { MoveKind, type Toolpath } from '../core/toolpath'
import type { Project } from '../core/types'

/** printed: the size the printer lays down (shrinkage-adjusted); fired: the finished size after the kiln. */
export type ExportSize = 'printed' | 'fired'

/** Factor from printed mm to the export size. */
export function exportScale(project: Project, size: ExportSize): number {
  return size === 'fired' ? 1 - Math.min(Math.max(project.design.shrinkage, 0), 50) / 100 : 1
}

/** `name_YYYYMMDD_HHMMSS`: the printer-safe stem shared by every file of one export. */
export function exportStem(project: Project, now = new Date()): string {
  return gcodeFileName(project.design.name, now).replace(/\.gcode$/, '')
}

/** Binary STL from indexed triangles (x, y, z per vertex, mm, Z up). */
export function writeBinaryStl(pos: ArrayLike<number>, index: ArrayLike<number>, header = 'Mud Wire'): Uint8Array {
  const tris = Math.floor(index.length / 3)
  const buf = new ArrayBuffer(84 + tris * 50)
  const bytes = new Uint8Array(buf)
  const dv = new DataView(buf)
  for (let i = 0; i < Math.min(header.length, 80); i++) bytes[i] = header.charCodeAt(i) & 0x7f
  dv.setUint32(80, tris, true)
  let o = 84
  for (let t = 0; t < tris; t++) {
    const a = index[t * 3] * 3
    const b = index[t * 3 + 1] * 3
    const c = index[t * 3 + 2] * 3
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2]
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2]
    let nx = uy * vz - uz * vy
    let ny = uz * vx - ux * vz
    let nz = ux * vy - uy * vx
    const l = Math.hypot(nx, ny, nz) || 1
    nx /= l
    ny /= l
    nz /= l
    for (const v of [nx, ny, nz]) {
      dv.setFloat32(o, v, true)
      o += 4
    }
    for (const p of [a, b, c])
      for (let k = 0; k < 3; k++) {
        dv.setFloat32(o, pos[p + k], true)
        o += 4
      }
    o += 2 // attribute byte count
  }
  return bytes
}

// --- DXF -----------------------------------------------------------------------------------------------------------

const DXF_LAYERS: [string, number][] = [
  ['WALL', 30], // orange
  ['BASE', 5], // blue
  ['TRAVEL', 8], // grey
]

/**
 * The toolpath as an R12 ASCII DXF: one 3D polyline per continuous run, on layers WALL and BASE (and TRAVEL if
 * asked). Coordinates are mm about the vase axis, Z up from the bed.
 */
export function toolpathDxf(tp: Toolpath, project: Project, size: ExportSize, includeTravel = false): string {
  const k = exportScale(project, size)
  const { originX: ox, originY: oy } = project.print
  const out: string[] = []
  const g = (code: number, v: string | number) => out.push(String(code), String(v))
  const num = (v: number) => (Math.abs(v) < 5e-4 ? '0' : v.toFixed(3))
  g(0, 'SECTION'); g(2, 'HEADER'); g(9, '$ACADVER'); g(1, 'AC1009'); g(9, '$INSUNITS'); g(70, 4); g(0, 'ENDSEC')
  g(0, 'SECTION'); g(2, 'TABLES')
  g(0, 'TABLE'); g(2, 'LTYPE'); g(70, 1)
  g(0, 'LTYPE'); g(2, 'CONTINUOUS'); g(70, 0); g(3, 'Solid line'); g(72, 65); g(73, 0); g(40, '0.0')
  g(0, 'ENDTAB')
  g(0, 'TABLE'); g(2, 'LAYER'); g(70, DXF_LAYERS.length)
  for (const [name, color] of DXF_LAYERS) {
    g(0, 'LAYER'); g(2, name); g(70, 0); g(62, color); g(6, 'CONTINUOUS')
  }
  g(0, 'ENDTAB'); g(0, 'ENDSEC')
  g(0, 'SECTION'); g(2, 'ENTITIES')
  const layerOf = (i: number) => (tp.kind[i] === MoveKind.Wall ? 'WALL' : tp.kind[i] === MoveKind.Base ? 'BASE' : 'TRAVEL')
  for (let i = 1; i < tp.count; ) {
    const layer = layerOf(i)
    let end = i
    while (end + 1 < tp.count && layerOf(end + 1) === layer) end++
    if (layer !== 'TRAVEL' || includeTravel) {
      g(0, 'POLYLINE'); g(8, layer); g(66, 1); g(10, 0); g(20, 0); g(30, 0); g(70, 8)
      for (let j = i - 1; j <= end; j++) {
        g(0, 'VERTEX'); g(8, layer)
        g(10, num((tp.pos[j * 3] - ox) * k)); g(20, num((tp.pos[j * 3 + 1] - oy) * k)); g(30, num(tp.pos[j * 3 + 2] * k))
        g(70, 32)
      }
      g(0, 'SEQEND'); g(8, layer)
    }
    i = end + 1
  }
  g(0, 'ENDSEC'); g(0, 'EOF')
  return out.join('\n') + '\n'
}

// --- STL of the printed bead (Preview view) ------------------------------------------------------------------------

/** The printed clay bead as a closed STL: the Preview view's mesh, with its open run ends capped. */
export function beadStl(tp: Toolpath, project: Project, size: ExportSize): Uint8Array {
  const k = exportScale(project, size)
  const { nozzle, baseSpacing, layerHeight, originX: ox, originY: oy } = project.print
  const bead = buildBead(tp, nozzle, baseSpacing, layerHeight)
  // three.js (x, z, −y) back to bed coordinates about the vase axis.
  const p = bead.position
  const pos = new Float32Array(p.length)
  for (let v = 0; v < p.length; v += 3) {
    pos[v] = (p[v] - ox) * k
    pos[v + 1] = (-p[v + 2] - oy) * k
    pos[v + 2] = p[v + 1] * k
  }
  const S = BEAD_SIDES
  const caps: number[] = []
  const centre = (r: number) => {
    const c = [0, 0, 0]
    for (let s = 0; s < S; s++) for (let a = 0; a < 3; a++) c[a] += pos[(r + s) * 3 + a] / S
    return c
  }
  const fan = (r: number, dir: number[], facing: 1 | -1) => {
    // Orient the fan so its normal points along `facing × dir` (out of the tube's end).
    const a = r * 3, b = (r + 1) * 3, c = (r + 2) * 3
    const n = [
      (pos[b + 1] - pos[a + 1]) * (pos[c + 2] - pos[a + 2]) - (pos[b + 2] - pos[a + 2]) * (pos[c + 1] - pos[a + 1]),
      (pos[b + 2] - pos[a + 2]) * (pos[c] - pos[a]) - (pos[b] - pos[a]) * (pos[c + 2] - pos[a + 2]),
      (pos[b] - pos[a]) * (pos[c + 1] - pos[a + 1]) - (pos[b + 1] - pos[a + 1]) * (pos[c] - pos[a]),
    ]
    const flip = (n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2]) * facing < 0
    for (let s = 1; s < S - 1; s++) caps.push(...(flip ? [r, r + s + 1, r + s] : [r, r + s, r + s + 1]))
  }
  for (const [v0, rings] of bead.runs) {
    if (rings < 2) continue
    const first = v0
    const second = v0 + S
    const last = v0 + (rings - 1) * S
    const prev = last - S
    const c0 = centre(first), c1 = centre(second), cl = centre(last), cp = centre(prev)
    fan(first, [c1[0] - c0[0], c1[1] - c0[1], c1[2] - c0[2]], -1)
    fan(last, [cl[0] - cp[0], cl[1] - cp[1], cl[2] - cp[2]], 1)
  }
  const index = new Uint32Array(bead.index.length + caps.length)
  index.set(bead.index)
  index.set(caps, bead.index.length)
  return writeBinaryStl(pos, index, 'Mud Wire printed bead')
}

// --- STL of the vase (3D view) -------------------------------------------------------------------------------------

/**
 * The vase as a closed solid: the wall is one bead (the nozzle) thick about the toolpath's centre line, with a solid
 * floor as thick as the base layers (or an open ring at the bottom when there is no base).
 */
export function vaseStl(surface: Surface, project: Project, size: ExportSize): Uint8Array {
  const { print } = project
  const k = size === 'fired' ? 1 / surface.scale : 1
  const H = surface.height
  const h = Math.max(print.layerHeight, 0.1)
  const C = Math.min(Math.max(print.pointsPerRev, 96), 360)
  const R = Math.min(Math.max(Math.ceil((H / h) * 2), 60), 600)
  const half = Math.max(print.nozzle / 2, 0.25)
  const f = Math.min(Math.max(print.firstLayerHeight ?? h, 0.1), H)
  const baseCount = Math.max(0, Math.min(Math.round(print.baseLayers), Math.floor((H - f) / h)))
  const floorZ = baseCount > 0 ? Math.min(f + (baseCount - 1) * h, H * 0.9) : 0

  const pos: number[] = []
  const idx: number[] = []
  const vert = (x: number, y: number, z: number) => (pos.push(x * k, y * k, z * k), pos.length / 3 - 1)
  // Rings climb to the rim at each angle (level, except on a non-planar loft): zOf(t) is the ring's height there.
  const ring = (zOf: (t: number) => number, rOf: (t: number, z: number) => number) => {
    const start = pos.length / 3
    for (let i = 0; i < C; i++) {
      const t = (i / C) * Math.PI * 2
      const z = zOf(t)
      const r = rOf(t, z)
      vert(r * Math.cos(t), r * Math.sin(t), z)
    }
    return start
  }
  const outer: number[] = []
  const inner: number[] = []
  for (let j = 0; j <= R; j++) outer.push(ring((t) => (surface.topAt(t) * j) / R, (t, z) => surface.radius(t, z) + half))
  for (let j = 0; j <= R; j++)
    inner.push(ring((t) => floorZ + ((surface.topAt(t) - floorZ) * j) / R, (t, z) => Math.max(surface.radius(t, z) - half, 0.5)))
  const at = (row: number, i: number) => row + (i % C)
  for (let j = 0; j < R; j++)
    for (let i = 0; i < C; i++) {
      const [a, b, c, d] = [at(outer[j], i), at(outer[j], i + 1), at(outer[j + 1], i), at(outer[j + 1], i + 1)]
      idx.push(a, b, c, b, d, c) // faces out
      const [ia, ib, ic, id] = [at(inner[j], i), at(inner[j], i + 1), at(inner[j + 1], i), at(inner[j + 1], i + 1)]
      idx.push(ia, ic, ib, ib, ic, id) // faces in (towards the axis)
    }
  // Rim: outer top to inner top, facing up.
  for (let i = 0; i < C; i++) {
    const [o0, o1, i0, i1] = [at(outer[R], i), at(outer[R], i + 1), at(inner[R], i), at(inner[R], i + 1)]
    idx.push(o0, o1, i0, o1, i1, i0)
  }
  if (baseCount > 0) {
    // Underside disc at z = 0 (facing down) and the inside floor at the top of the base (facing up).
    const cb = vert(0, 0, 0)
    const cf = vert(0, 0, floorZ)
    for (let i = 0; i < C; i++) {
      idx.push(cb, at(outer[0], i + 1), at(outer[0], i))
      idx.push(cf, at(inner[0], i), at(inner[0], i + 1))
    }
  } else {
    // Open bottom: a ring joining the outer and inner walls, facing down.
    for (let i = 0; i < C; i++) {
      const [o0, o1, i0, i1] = [at(outer[0], i), at(outer[0], i + 1), at(inner[0], i), at(inner[0], i + 1)]
      idx.push(o0, i0, o1, o1, i0, i1)
    }
  }
  return writeBinaryStl(pos, idx, 'Mud Wire vase')
}
