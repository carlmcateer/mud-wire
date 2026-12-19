import { describe, expect, it } from 'vitest'
import { findCollisions, nozzleClearance } from './collision'
import { defaultProject, nozzlePreset, sanitizePrint } from './defaults'
import { makeSection } from './loft'
import { generateToolpath, MoveKind } from './toolpath'
import type { LoftData, Project } from './types'

const shape = { nozzle: 8, tipDiameter: 12, tipLength: 18, coneAngle: 45, bodyDiameter: 40 }

describe('nozzle model', () => {
  it('is open in the bore, level across the end face, then rises up the cone to the body', () => {
    const n = nozzleClearance(shape)
    expect(n.height(2)).toBeNull()
    expect(n.height(4)).toBe(0)
    expect(n.height(6)).toBe(0)
    expect(n.height(10)).toBeCloseTo(18 + 4, 6)
    expect(n.height(20)).toBeCloseTo(18 + 14, 6)
    expect(n.height(21)).toBeNull()
    expect(n.top).toBeCloseTo(32, 6)
  })

  it('a steeper cone gives more clearance', () => {
    expect(nozzleClearance({ ...shape, coneAngle: 70 }).height(10)!).toBeGreaterThan(nozzleClearance(shape).height(10)!)
  })
})

describe('collision check', () => {
  /** Points on a line, as a path: [x, y, z] per move, all wall. */
  const path = (pts: [number, number, number][]) => {
    const pos = new Float32Array(pts.flat())
    const kind = new Uint8Array(pts.length).fill(MoveKind.Wall)
    return { pos, kind, count: pts.length }
  }
  const print = { ...shape, collisionAllowance: 1, originX: 0, originY: 0 }

  it('finds the tip rim riding through its own fresh bead going downhill', () => {
    // 45° downhill: the bead 5 mm behind is 5 mm higher, under the end face.
    const pts: [number, number, number][] = []
    for (let i = 0; i <= 40; i++) pts.push([i, 0, 100 - i])
    const p = path(pts)
    const c = findCollisions(p.pos, p.kind, p.count, print, MoveKind.Wall, 200)
    expect(c.total).toBe(1)
    expect(c.areas[0].part).toBe('tip')
    expect(c.areas[0].depth).toBeCloseTo(6, 0)
    expect(c.depth[c.areas[0].at]).toBeCloseTo(c.areas[0].depth, 6)
  })

  it('ignores climbing and level paths', () => {
    const up: [number, number, number][] = []
    for (let i = 0; i <= 40; i++) up.push([i, 0, i * 0.2])
    const p = path(up)
    expect(findCollisions(p.pos, p.kind, p.count, print, MoveKind.Wall, 200).total).toBe(0)
  })

  it('respects the allowance', () => {
    const pts: [number, number, number][] = []
    for (let i = 0; i <= 40; i++) pts.push([i, 0, 100 - i * 0.25])
    const p = path(pts)
    expect(findCollisions(p.pos, p.kind, p.count, print, MoveKind.Wall, 200).total).toBe(1)
    expect(findCollisions(p.pos, p.kind, p.count, { ...print, collisionAllowance: 2 }, MoveKind.Wall, 200).total).toBe(0)
  })
})

describe('collisions on vases', () => {
  const circle = (dia: number) => ({ kind: 'ellipse' as const, w: dia, d: dia, rotate: 0 })
  /** Like the test vase: a saddle pulled 80 mm down at ±Y on the middle section. */
  const steepLoft = (): Project => {
    const p = defaultProject()
    const sections = [makeSection(0, circle(100), 2), makeSection(100, circle(120), 2), makeSection(200, circle(90), 2)]
    sections[1].points = sections[1].points.map((q) => (Math.abs(q.x) < 1 ? { ...q, dz: -80 } : q))
    p.design.source = 'loft'
    p.design.loft = { continuity: 2, sections } as LoftData
    p.design.texture.type = 'none'
    return p
  }

  it('finds none on a plain revolve or a straight loft', () => {
    expect(generateToolpath(defaultProject()).collisions!.total).toBe(0)
    const p = defaultProject()
    p.design.source = 'loft'
    p.design.loft = { continuity: 2, sections: [makeSection(0, circle(100), 2), makeSection(150, circle(100), 2)] }
    expect(generateToolpath(p).collisions!.total).toBe(0)
  })

  it('finds the steep flanks of a saddle loft, deepest first, with a warning', () => {
    const tp = generateToolpath(steepLoft())
    const c = tp.collisions!
    expect(c.total).toBeGreaterThan(0)
    // Grouped across laps, not one per lap.
    expect(c.total).toBeLessThan(10)
    for (let i = 1; i < c.areas.length; i++) expect(c.areas[i].depth).toBeLessThanOrEqual(c.areas[i - 1].depth)
    const a = c.areas[0]
    expect(a.laps).toBeGreaterThan(3)
    expect(a.zMax).toBeGreaterThan(a.zMin)
    expect(c.depth[a.at]).toBeCloseTo(a.depth, 5)
    expect(tp.warnings.some((w) => /nozzle hits earlier clay/.test(w.text))).toBe(true)
  })

  it('a bigger allowance finds fewer, shallower hits', () => {
    const base = generateToolpath(steepLoft()).collisions!
    const p = steepLoft()
    p.print.collisionAllowance = 4
    const loose = generateToolpath(p).collisions!
    const hits = (d: Float32Array) => d.reduce((n, v) => n + (v > 0 ? 1 : 0), 0)
    expect(hits(loose.depth)).toBeLessThan(hits(base.depth))
  })
})

describe('nozzle settings', () => {
  it('fills in and clamps the nozzle shape', () => {
    expect(sanitizePrint({})).toMatchObject({ tipDiameter: 12, tipLength: 18, coneAngle: 45, bodyDiameter: 40, collisionAllowance: 1 })
    expect(sanitizePrint({ nozzle: 8, tipDiameter: 2, bodyDiameter: 1, coneAngle: 200 })).toMatchObject({ tipDiameter: 8.5, bodyDiameter: 8.5, coneAngle: 89 })
  })

  it('picking a nozzle sets the tip to the bore + 4 mm', () => {
    expect(nozzlePreset(6).tipDiameter).toBe(10)
    expect(nozzlePreset(7).tipDiameter).toBe(11)
  })
})
