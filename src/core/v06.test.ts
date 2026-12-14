import DxfParser from 'dxf-parser'
import { describe, expect, it } from 'vitest'
import { beadStl, toolpathDxf, vaseStl } from '../io/exports'
import { defaultProject, normalizeProject, nozzlePreset } from './defaults'
import { defaultLoft } from './loft'
import { autoFlowSpan, flowAt, flowColor, MIN_AUTO_SPAN, relativeFlow } from './flow'
import { makeSurface } from './surface'
import { generateToolpath, MoveKind } from './toolpath'
import type { Project } from './types'

const cyl = (r = 40, h = 100): Project => {
  const p = defaultProject()
  p.design.points = [{ z: 0, r, w: 1 }, { z: h / 2, r, w: 1 }, { z: h, r, w: 1 }]
  p.print.pointsPerRev = 120
  return p
}

/** Read a binary STL: triangle count from the header, and the vertices. */
function readStl(b: Uint8Array) {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const n = dv.getUint32(80, true)
  const v: number[][] = []
  for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) {
    const o = 84 + t * 50 + 12 + k * 12
    v.push([dv.getFloat32(o, true), dv.getFloat32(o + 4, true), dv.getFloat32(o + 8, true)])
  }
  return { n, v, bytes: b.length }
}

/** Every directed edge appears once and its reverse once: closed and consistently oriented. */
function watertight(v: number[][]): boolean {
  const key = (p: number[]) => p.map((x) => x.toFixed(4)).join(',')
  const edges = new Map<string, number>()
  for (let t = 0; t < v.length; t += 3)
    for (let k = 0; k < 3; k++) {
      const e = `${key(v[t + k])}>${key(v[t + ((k + 1) % 3)])}`
      edges.set(e, (edges.get(e) ?? 0) + 1)
    }
  for (const [e, c] of edges) {
    const [a, b] = e.split('>')
    if (c !== 1 || edges.get(`${b}>${a}`) !== 1) return false
  }
  return true
}

const signedVolume = (v: number[][]) => {
  let s = 0
  for (let t = 0; t < v.length; t += 3) {
    const [a, b, c] = [v[t], v[t + 1], v[t + 2]]
    s += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6
  }
  return s
}

const bbox = (v: number[][]) => {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
  for (const p of v) for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k], p[k])), (hi[k] = Math.max(hi[k], p[k]))
  return { lo, hi }
}

describe('first layer height', () => {
  it('defaults to 40 % of the nozzle, and nozzle presets set it with base flow 1', () => {
    expect(defaultProject().print.firstLayerHeight).toBeCloseTo(3.2)
    expect(nozzlePreset(5)).toMatchObject({ firstLayerHeight: 2, baseFlow: 1 })
  })

  it('puts the first base layer at f and stacks layers on it, with f/h of the clay on layer 1', () => {
    const p = cyl()
    p.print.baseLayers = 2
    p.print.basePattern = 'concentric'
    p.print.firstLayerHeight = 2
    const tp = generateToolpath(p)
    const zs = new Set<number>()
    const ePerMm = new Map<number, number>()
    for (let i = 1; i < tp.count; i++) {
      if (tp.kind[i] !== MoveKind.Base || tp.e[i] <= 0) continue
      const z = Math.round(tp.pos[i * 3 + 2] * 1000) / 1000
      zs.add(z)
      const d = Math.hypot(tp.pos[i * 3] - tp.pos[i * 3 - 3], tp.pos[i * 3 + 1] - tp.pos[i * 3 - 2])
      if (d > 1 && !ePerMm.has(z)) ePerMm.set(z, tp.e[i] / d)
    }
    expect([...zs].sort((a, b) => a - b)).toEqual([2, 5.5])
    expect(ePerMm.get(2)! / ePerMm.get(5.5)!).toBeCloseTo(2 / 3.5, 3)
    // The wall starts one layer above the base.
    let w = 0
    while (tp.kind[w] !== MoveKind.Wall) w++
    expect(tp.pos[w * 3 + 2]).toBeCloseTo(9)
  })

  it('with no base the wall\'s flat lap is the thin first layer', () => {
    const p = cyl()
    p.print.baseLayers = 0
    p.print.firstLayerHeight = 2
    const tp = generateToolpath(p)
    expect(tp.pos[2]).toBeCloseTo(2)
    const rel = relativeFlow(tp, p.print)
    expect(rel[10]).toBeCloseTo(2 / 3.5, 3)
  })

  it('old saves get 40 % of their own nozzle, and base flow 0.5 moves to 1', () => {
    const p = normalizeProject({ print: { nozzle: 5, baseFlow: 0.5 } })
    expect(p.print.firstLayerHeight).toBeCloseTo(2)
    expect(p.print.baseFlow).toBe(1)
    expect(normalizeProject({ print: { baseFlow: 0.7 } }).print.baseFlow).toBe(0.7)
  })
})

describe('flow heatmap', () => {
  it('is 100 % on the steady wall, ramps on the first spiral lap and shows the base flow', () => {
    const p = cyl()
    p.print.baseFlow = 1.2
    p.print.baseSpacing = 6
    p.print.basePattern = 'concentric'
    const tp = generateToolpath(p)
    const rel = relativeFlow(tp, p.print)
    expect(rel[tp.count - 400]).toBeCloseTo(1, 3)
    let i = 1
    while (tp.kind[i] !== MoveKind.Base || tp.e[i] <= 0) i++
    // Base layer 1 is thinner (first layer); find a move on a later base layer.
    const z1 = tp.pos[i * 3 + 2]
    while (tp.kind[i] !== MoveKind.Base || tp.pos[i * 3 + 2] <= z1 + 1) i++
    expect(rel[i]).toBeCloseTo((1.2 * 6) / 8, 2)
    let w = 0
    while (tp.kind[w] !== MoveKind.Wall) w++
    const N = 120
    expect(rel[w + N + 1]).toBeLessThan(0.05) // first point of the spiral's start ramp
    expect(Number.isNaN(rel[0])).toBe(true)
  })

  it('colours: blue when starved, green at 100 %, red when over', () => {
    const [r0, , b0] = flowColor(0)
    expect(b0).toBeGreaterThan(r0)
    const [r1, g1] = flowColor(1)
    expect(g1).toBeGreaterThan(r1)
    const [r2, g2] = flowColor(2)
    expect(r2).toBeGreaterThan(g2)
  })

  it('log scale: half and double the clay are equally far from green, and the span sets the range', () => {
    const lo = flowColor(1 / 1.2, 0.2)
    const hi = flowColor(1.2, 0.2)
    expect(lo).toEqual(flowColor(0, 0.2)) // the blue end
    expect(hi).toEqual(flowColor(9, 0.2)) // the red end
    // A 5 % change is barely visible on a ±50 % range but clearly coloured on ±10 %.
    const g = flowColor(1)
    const d = (c: number[]) => Math.hypot(c[0] - g[0], c[1] - g[1], c[2] - g[2])
    expect(d(flowColor(1.05, 0.1))).toBeGreaterThan(3 * d(flowColor(1.05, 0.5)))
    expect(flowAt(-1, 0.25)).toBeCloseTo(0.8)
    expect(flowAt(1, 0.25)).toBeCloseTo(1.25)
  })

  it('auto range: a plain wall stays at the ±5 % minimum, ignoring the start ramp and rim taper', () => {
    const p = cyl()
    const tp = generateToolpath(p)
    expect(autoFlowSpan(tp, relativeFlow(tp, p.print), p.print.pointsPerRev)).toBeCloseTo(MIN_AUTO_SPAN)
  })

  it('auto range fits a loft wall whose layers vary', () => {
    const p = cyl()
    p.design.source = 'loft'
    p.design.loft = defaultLoft()
    const tp = generateToolpath(p)
    const rel = relativeFlow(tp, p.print)
    const span = autoFlowSpan(tp, rel, p.print.pointsPerRev)
    expect(span).toBeGreaterThan(MIN_AUTO_SPAN)
    expect(span).toBeLessThan(0.5)
  })
})

describe('downloads', () => {
  it('DXF parses, with one vertex per extruding move plus each run\'s start', () => {
    const p = cyl()
    const tp = generateToolpath(p)
    const dxf = new DxfParser().parseSync(toolpathDxf(tp, p, 'printed'))!
    const ents = dxf.entities as unknown as { type: string; layer: string; vertices: { x: number; y: number; z: number }[] }[]
    expect(ents.every((e) => e.type === 'POLYLINE')).toBe(true)
    expect(new Set(ents.map((e) => e.layer))).toEqual(new Set(['WALL', 'BASE']))
    let moves = 0
    for (let i = 1; i < tp.count; i++) if (tp.kind[i] !== MoveKind.Travel) moves++
    const verts = ents.reduce((s, e) => s + e.vertices.length, 0)
    expect(verts).toBe(moves + ents.length)
    const top = Math.max(...ents.flatMap((e) => e.vertices.map((v) => v.z ?? 0)))
    expect(top).toBeCloseTo(tp.stats.height, 2)
  })

  it('fired-size exports are the printed size × (1 − shrinkage)', () => {
    const p = cyl()
    p.design.shrinkage = 10
    const tp = generateToolpath(p)
    const top = (s: string) => Math.max(...[...s.matchAll(/\n30\n([-\d.]+)/g)].map((m) => Number(m[1])))
    expect(top(toolpathDxf(tp, p, 'fired'))).toBeCloseTo(top(toolpathDxf(tp, p, 'printed')) * 0.9, 2)
    const surface = makeSurface(p)
    const printed = bbox(readStl(vaseStl(surface, p, 'printed')).v)
    const fired = bbox(readStl(vaseStl(surface, p, 'fired')).v)
    expect(fired.hi[2]).toBeCloseTo(100, 3)
    expect(printed.hi[2]).toBeCloseTo(100 / 0.9, 3)
    expect(fired.hi[0]).toBeCloseTo(printed.hi[0] * 0.9, 3)
  })

  it('the solid vase STL is watertight, outward facing, with a header count that matches', () => {
    for (const baseLayers of [3, 0]) {
      const p = cyl(30, 60)
      p.print.baseLayers = baseLayers
      p.print.pointsPerRev = 96
      p.design.shrinkage = 0
      const b = vaseStl(makeSurface(p), p, 'fired')
      const { n, v, bytes } = readStl(b)
      expect(bytes).toBe(84 + n * 50)
      expect(watertight(v)).toBe(true)
      // Volume ≈ wall shell (+ floor): positive means the faces point out.
      const wall = Math.PI * (34 ** 2 - 26 ** 2) * 60
      expect(signedVolume(v)).toBeGreaterThan(wall * 0.95)
    }
  })

  it('the printed-bead STL is closed and outward facing', () => {
    const p = cyl(30, 30)
    p.print.pointsPerRev = 60
    const tp = generateToolpath(p)
    const { v } = readStl(beadStl(tp, p, 'printed'))
    expect(watertight(v)).toBe(true)
    expect(signedVolume(v)).toBeGreaterThan(0)
  })
})
