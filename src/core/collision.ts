import type { PrintSettings } from './types'

/** Which part of the nozzle meets the clay: the end face round the bore, or the cone (and tip side) above it. */
export type CollisionPart = 'tip' | 'cone'

/** A region where the nozzle sinks into clay laid earlier: runs of moves on consecutive laps at about one angle. */
export interface CollisionArea {
  /** First and last move of the region. */
  from: number
  to: number
  /** The deepest move, and its height, angle round the vase (degrees, 0 = +X) and depth (mm). */
  at: number
  z: number
  angle: number
  depth: number
  part: CollisionPart
  /** Height range of the region (mm) and how many laps it spans. */
  zMin: number
  zMax: number
  laps: number
}

export interface Collisions {
  /** Depth (mm) the nozzle sinks into earlier clay at each move; 0 = clear. */
  depth: Float32Array
  /** Deepest first, at most MAX_AREAS. */
  areas: CollisionArea[]
  /** How many areas there are in all. */
  total: number
}

type NozzleShape = Pick<PrintSettings, 'nozzle' | 'tipDiameter' | 'tipLength' | 'coneAngle' | 'bodyDiameter'>

export const MAX_AREAS = 50
const MAX_CHECKED = 150_000
const CELL = 8

/**
 * The nozzle as a vertical solid of revolution: for a radius r from its axis, how far above the tip face its
 * underside is (mm), or null where there is no nozzle (inside the bore, or past the body).
 *
 * - bore (r < nozzle / 2): open, clay is meant to be there;
 * - end face (nozzle / 2 … tipDiameter / 2): level with the tip;
 * - tip side and cone (tipDiameter / 2 … bodyDiameter / 2): tipLength up, then rising at coneAngle from horizontal.
 */
export function nozzleClearance(p: NozzleShape) {
  const bore = p.nozzle / 2
  const tip = Math.max(p.tipDiameter / 2, bore)
  const body = Math.max(p.bodyDiameter / 2, tip)
  const slope = Math.tan((Math.min(Math.max(p.coneAngle, 1), 89) * Math.PI) / 180)
  const height = (r: number): number | null => {
    if (r < bore || r > body) return null
    if (r <= tip) return 0
    return p.tipLength + (r - tip) * slope
  }
  return { bore, tip, body, height, top: p.tipLength + (body - tip) * slope }
}

/**
 * Where the nozzle, following the path, sinks into clay laid earlier. Wall moves are checked in print order against
 * every earlier extruded point (base and wall), treating each as the crest of its bead (its top at the point's Z).
 * Depths up to `collisionAllowance` (soft clay giving way) don't count. Colliding moves close together form a run;
 * runs on consecutive laps (`lapMoves` moves per lap) at about the same angle form one area.
 */
export function findCollisions(
  pos: Float32Array,
  kind: Uint8Array,
  count: number,
  print: NozzleShape & Pick<PrintSettings, 'collisionAllowance' | 'originX' | 'originY'>,
  wallKind: number,
  lapMoves: number,
): Collisions {
  const gap = Math.max(4, Math.round(lapMoves / 8))
  const depth = new Float32Array(count)
  const partAt = new Uint8Array(count)
  const nz = nozzleClearance(print)
  const allow = Math.max(print.collisionAllowance ?? 1, 0)
  const R = nz.body
  const R2 = R * R
  const grid = new Map<number, number[]>()
  const key = (cx: number, cy: number, cz: number) => ((cx + 2048) * 4096 + (cy + 2048)) * 4096 + (cz + 1024)
  const insert = (j: number) => {
    const k = key(Math.floor(pos[j * 3] / CELL), Math.floor(pos[j * 3 + 1] / CELL), Math.floor(pos[j * 3 + 2] / CELL))
    const cell = grid.get(k)
    if (cell) cell.push(j)
    else grid.set(k, [j])
  }
  let walls = 0
  for (let i = 0; i < count; i++) if (kind[i] === wallKind) walls++
  const stride = Math.max(1, Math.ceil(walls / MAX_CHECKED))
  let seen = 0
  let last = -1
  for (let i = 0; i < count; i++) {
    const isWall = kind[i] === wallKind
    if (isWall && seen++ % stride === 0) {
      const x = pos[i * 3]
      const y = pos[i * 3 + 1]
      const z = pos[i * 3 + 2]
      let best = 0
      let part = 0
      const x0 = Math.floor((x - R) / CELL)
      const x1 = Math.floor((x + R) / CELL)
      const y0 = Math.floor((y - R) / CELL)
      const y1 = Math.floor((y + R) / CELL)
      const z0 = Math.floor((z + allow) / CELL)
      const z1 = Math.floor((z + nz.top + allow) / CELL)
      for (let cx = x0; cx <= x1; cx++)
        for (let cy = y0; cy <= y1; cy++)
          for (let cz = z0; cz <= z1; cz++) {
            const cell = grid.get(key(cx, cy, cz))
            if (!cell) continue
            for (const j of cell) {
              const dz = pos[j * 3 + 2] - z
              if (dz <= allow) continue
              const dx = pos[j * 3] - x
              const dy = pos[j * 3 + 1] - y
              const d2 = dx * dx + dy * dy
              if (d2 > R2) continue
              const r = Math.max(Math.sqrt(d2), nz.bore)
              const h = nz.height(r)
              if (h === null) continue
              const sink = dz - h
              if (sink > best) {
                best = sink
                part = r <= nz.tip ? 1 : 2
              }
            }
          }
      if (best > allow) {
        depth[i] = best
        partAt[i] = part
      }
      last = i
    } else if (isWall && last >= 0) {
      // Not checked (very long paths): take the last checked move's result.
      depth[i] = depth[last]
      partAt[i] = partAt[last]
    }
    // Clay laid by this move is there for the moves after it.
    if (kind[i] !== 0) insert(i)
  }

  const ox = print.originX ?? 0
  const oy = print.originY ?? 0
  const angleOf = (i: number) => ((Math.atan2(pos[i * 3 + 1] - oy, pos[i * 3] - ox) * 180) / Math.PI + 360) % 360
  // Runs: colliding moves with gaps of at most `gap` moves.
  const runs: { from: number; to: number; at: number }[] = []
  let run: { from: number; to: number; at: number } | null = null
  let quiet = 0
  for (let i = 0; i < count; i++) {
    if (depth[i] > 0) {
      if (!run) run = { from: i, to: i, at: i }
      run.to = i
      if (depth[i] > depth[run.at]) run.at = i
      quiet = 0
    } else if (run && ++quiet > gap) {
      runs.push(run)
      run = null
    }
  }
  if (run) runs.push(run)
  // Areas: a run joins an area whose last run ended within about a lap and a half, at an angle within 30°.
  const areas: (CollisionArea & { lastTo: number; lastAngle: number })[] = []
  for (const r of runs) {
    const ang = angleOf(r.at)
    const z = pos[r.at * 3 + 2]
    const near = areas.find((a) => r.from - a.lastTo <= lapMoves * 1.5 && Math.abs(((ang - a.lastAngle + 540) % 360) - 180) <= 30)
    if (near) {
      near.to = r.to
      near.lastTo = r.to
      near.lastAngle = ang
      near.laps++
      near.zMin = Math.min(near.zMin, z)
      near.zMax = Math.max(near.zMax, z)
      if (depth[r.at] > near.depth) {
        near.at = r.at
        near.depth = depth[r.at]
      }
    } else areas.push({ from: r.from, to: r.to, at: r.at, z, angle: ang, depth: depth[r.at], part: 'tip', zMin: z, zMax: z, laps: 1, lastTo: r.to, lastAngle: ang })
  }
  for (const a of areas) {
    a.z = pos[a.at * 3 + 2]
    a.angle = angleOf(a.at)
    a.part = partAt[a.at] === 2 ? 'cone' : 'tip'
  }
  areas.sort((p, q) => q.depth - p.depth)
  return {
    depth,
    areas: areas.slice(0, MAX_AREAS).map(({ lastTo: _t, lastAngle: _a, ...a }) => a),
    total: areas.length,
  }
}
