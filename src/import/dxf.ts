import DxfParser from 'dxf-parser'
import { clampedKnots, evalNurbs } from '../core/nurbs'
import { chainPieces, type Loop, type Pt } from '../core/outline'

type AnyEntity = Record<string, any>

function arcPoints(cx: number, cy: number, r: number, a0: number, a1: number): Pt[] {
  let sweep = a1 - a0
  while (sweep <= 0) sweep += Math.PI * 2
  const n = Math.max(8, Math.ceil((sweep / (Math.PI * 2)) * 128))
  const out: Pt[] = []
  for (let i = 0; i <= n; i++) {
    const a = a0 + (sweep * i) / n
    out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)])
  }
  return out
}

/** Points along a polyline segment with a DXF bulge (tan of a quarter of the arc angle). */
function bulgeSegment(p: Pt, q: Pt, bulge: number): Pt[] {
  if (!bulge) return [q]
  const theta = 4 * Math.atan(bulge)
  const chord = Math.hypot(q[0] - p[0], q[1] - p[1])
  if (chord < 1e-12) return [q]
  const r = chord / (2 * Math.sin(Math.abs(theta) / 2))
  const mx = (p[0] + q[0]) / 2
  const my = (p[1] + q[1]) / 2
  const h = Math.sqrt(Math.max(r * r - (chord / 2) ** 2, 0))
  const nx = -(q[1] - p[1]) / chord
  const ny = (q[0] - p[0]) / chord
  const sign = (bulge > 0 ? 1 : -1) * (Math.abs(theta) > Math.PI ? -1 : 1)
  const cx = mx + nx * h * sign
  const cy = my + ny * h * sign
  const a0 = Math.atan2(p[1] - cy, p[0] - cx)
  const n = Math.max(4, Math.ceil((Math.abs(theta) / (Math.PI * 2)) * 128))
  const out: Pt[] = []
  for (let i = 1; i <= n; i++) {
    const a = a0 + (theta * i) / n
    out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)])
  }
  return out
}

function polyline(vertices: { x: number; y: number; bulge?: number }[], closed: boolean): Loop {
  const pts: Pt[] = []
  if (!vertices.length) return pts
  pts.push([vertices[0].x, vertices[0].y])
  const n = vertices.length
  const last = closed ? n : n - 1
  for (let i = 0; i < last; i++) {
    const a = vertices[i]
    const b = vertices[(i + 1) % n]
    pts.push(...bulgeSegment([a.x, a.y], [b.x, b.y], a.bulge ?? 0))
  }
  return pts
}

function spline(e: AnyEntity): Pt[] {
  const cps: { x: number; y: number }[] = e.controlPoints ?? []
  const p: number = e.degreeOfSplineCurve ?? 3
  if (cps.length >= 2) {
    const deg = Math.min(p, cps.length - 1)
    let U: number[] = e.knotValues ?? []
    if (U.length !== cps.length + deg + 1) U = clampedKnots(cps.length, deg)
    const w: number[] = e.weights ?? []
    const pts = cps.map((c, i) => ({ x: c.x, y: c.y, w: w[i] ?? 1 }))
    const u0 = U[deg]
    const u1 = U[cps.length]
    const n = Math.max(64, cps.length * 16)
    const out: Pt[] = []
    for (let i = 0; i <= n; i++) {
      const u = u0 + ((u1 - u0) * i) / n
      out.push(evalNurbs(pts, deg, U, u))
    }
    return out
  }
  return (e.fitPoints ?? []).map((f: { x: number; y: number }) => [f.x, f.y] as Pt)
}

/** Parse a DXF file into 2D loops (open pieces are chained by matching endpoints). */
export function parseDxf(text: string): Loop[] {
  const dxf = new DxfParser().parseSync(text)
  if (!dxf) throw new Error('Could not read the DXF file.')
  const closed: Loop[] = []
  const pieces: Loop[] = []
  for (const e of dxf.entities as AnyEntity[]) {
    switch (e.type) {
      case 'LWPOLYLINE':
      case 'POLYLINE': {
        const isClosed = !!e.shape
        const l = polyline(e.vertices ?? [], isClosed)
        ;(isClosed ? closed : pieces).push(l)
        break
      }
      case 'LINE':
        if (e.vertices?.length >= 2) pieces.push([[e.vertices[0].x, e.vertices[0].y], [e.vertices[1].x, e.vertices[1].y]])
        break
      case 'CIRCLE':
        closed.push(arcPoints(e.center.x, e.center.y, e.radius, 0, Math.PI * 2))
        break
      case 'ARC':
        pieces.push(arcPoints(e.center.x, e.center.y, e.radius, e.startAngle, e.endAngle))
        break
      case 'ELLIPSE': {
        const mx = e.majorAxisEndPoint.x
        const my = e.majorAxisEndPoint.y
        const a = Math.hypot(mx, my)
        const b = a * e.axisRatio
        const rot = Math.atan2(my, mx)
        let t0 = e.startAngle ?? 0
        let t1 = e.endAngle ?? Math.PI * 2
        if (t1 <= t0) t1 += Math.PI * 2
        const full = Math.abs(t1 - t0 - Math.PI * 2) < 1e-6
        const n = 128
        const pts: Pt[] = []
        for (let i = 0; i <= n; i++) {
          const t = t0 + ((t1 - t0) * i) / n
          const x = a * Math.cos(t)
          const y = b * Math.sin(t)
          pts.push([e.center.x + x * Math.cos(rot) - y * Math.sin(rot), e.center.y + x * Math.sin(rot) + y * Math.cos(rot)])
        }
        ;(full ? closed : pieces).push(pts)
        break
      }
      case 'SPLINE': {
        const pts = spline(e)
        if (pts.length >= 2) (e.closed ? closed : pieces).push(pts)
        break
      }
    }
  }
  let size = 0
  for (const l of [...closed, ...pieces]) for (const [x, y] of l) size = Math.max(size, Math.abs(x), Math.abs(y))
  const chained = chainPieces(pieces, Math.max(size, 1) * 1e-4)
  const loops = [...closed.map((l) => (l.length > 1 ? [...l, l[0]] : l)), ...chained]
  if (!loops.length) throw new Error('No lines, polylines, arcs, circles or splines found in the DXF.')
  return loops
}
