import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { defaultProject } from './defaults'
import { generateGcode } from './gcode'
import { evalNurbs, clampedKnots } from './nurbs'
import { buildProfile, radiusAt } from './profile'
import { generateToolpath, MoveKind } from './toolpath'
import type { Project } from './types'

const cylinder = (r = 35, h = 90): Project => {
  const p = defaultProject()
  p.design.points = [
    { z: 0, r, w: 1 },
    { z: h / 2, r, w: 1 },
    { z: h, r, w: 1 },
  ]
  return p
}

describe('nurbs', () => {
  it('passes through the end control points', () => {
    const pts = [
      { x: 10, y: 0, w: 1 },
      { x: 30, y: 20, w: 2 },
      { x: 5, y: 40, w: 1 },
      { x: 20, y: 60, w: 1 },
    ]
    const U = clampedKnots(4, 3)
    expect(evalNurbs(pts, 3, U, 0)).toEqual([10, 0])
    const [x, y] = evalNurbs(pts, 3, U, 1)
    expect(x).toBeCloseTo(20)
    expect(y).toBeCloseTo(60)
  })

  it('a straight profile gives a constant radius', () => {
    const lut = buildProfile(cylinder(40, 100).design.points)
    expect(lut.monotonic).toBe(true)
    expect(radiusAt(lut, 0)).toBeCloseTo(40)
    expect(radiusAt(lut, 63)).toBeCloseTo(40)
    expect(lut.height).toBeCloseTo(100)
  })

  it('detects a profile that folds back', () => {
    const lut = buildProfile([
      { z: 0, r: 40, w: 1 },
      { z: 100, r: 50, w: 1 },
      { z: 0, r: 60, w: 1 },
      { z: 0, r: 70, w: 1 },
      { z: 100, r: 40, w: 1 },
    ])
    expect(lut.monotonic).toBe(false)
  })
})

describe('toolpath', () => {
  it('spiral rises exactly one layer per revolution', () => {
    const p = cylinder()
    p.print.baseLayers = 0
    const tp = generateToolpath(p)
    const N = p.print.pointsPerRev
    // First revolution is flat, then the spiral begins.
    const zAt = (i: number) => tp.pos[i * 3 + 2]
    const start = N + 1
    expect(zAt(start + N) - zAt(start)).toBeCloseTo(p.print.layerHeight, 4)
    expect(zAt(0)).toBeCloseTo(p.print.layerHeight)
    expect(Math.max(...Array.from({ length: tp.count }, (_, i) => zAt(i)))).toBeCloseTo(90, 3)
  })

  it('E per mm matches the reference print (~0.69 at 4 mm nozzle, 3.5 mm layers)', () => {
    const tp = generateToolpath(cylinder())
    const i = tp.count - 400
    const d = Math.hypot(
      tp.pos[i * 3] - tp.pos[i * 3 - 3],
      tp.pos[i * 3 + 1] - tp.pos[i * 3 - 2],
      tp.pos[i * 3 + 2] - tp.pos[i * 3 - 1],
    )
    expect(tp.e[i] / d).toBeCloseTo(0.7, 2)
  })

  it('never drops below the base once the wall starts', () => {
    const tp = generateToolpath(cylinder())
    let firstWall = -1
    for (let i = 0; i < tp.count; i++) if (tp.kind[i] === MoveKind.Wall) { firstWall = i; break }
    const baseTop = 3 * 3.5
    for (let i = firstWall; i < tp.count; i++) expect(tp.pos[i * 3 + 2]).toBeGreaterThan(baseTop)
  })

  it('applies shrinkage compensation', () => {
    const p = cylinder(40, 100)
    p.design.shrinkage = 10
    const tp = generateToolpath(p)
    expect(tp.stats.height).toBeCloseTo(100 / 0.9, 3)
    expect(tp.stats.maxDiameter).toBeCloseTo(80 / 0.9, 0)
  })
})

describe('gcode', () => {
  it('uses the reference dialect', () => {
    const p = cylinder()
    const g = generateGcode(p, generateToolpath(p))
    expect(g).toContain('M83')
    expect(g).toMatch(/\nG1 F700 X-?[\d.]+ Y-?[\d.]+ Z[\d.]+ E[\d.]+\n/)
    expect(g.trimEnd().endsWith('G90                         ;absolute positioning')).toBe(true)
  })

  it('matches the reference file wall E ratio', () => {
    let ref: string
    try {
      ref = readFileSync(new URL('../../reference/mud_pathTest 3.gcode', import.meta.url), 'utf8')
    } catch {
      return // reference file not present
    }
    const lines = ref.split('\n').filter((l) => /^G1 F700 X/.test(l))
    const nums = lines.map((l) => l.match(/-?[\d.]+/g)!.map(Number))
    const ratios: number[] = []
    for (let i = nums.length - 500; i < nums.length; i++) {
      const [, , x, y, z, e] = nums[i]
      const [, , px, py, pz] = nums[i - 1]
      ratios.push(e / Math.hypot(x - px, y - py, z - pz))
    }
    const refRatio = ratios.reduce((a, b) => a + b) / ratios.length
    const p = cylinder()
    const tp = generateToolpath(p)
    const i = tp.count - 400
    const d = Math.hypot(tp.pos[i * 3] - tp.pos[i * 3 - 3], tp.pos[i * 3 + 1] - tp.pos[i * 3 - 2], tp.pos[i * 3 + 2] - tp.pos[i * 3 - 1])
    expect(Math.abs(tp.e[i] / d - refRatio) / refRatio).toBeLessThan(0.1)
  })
})

describe('safety limits', () => {
  it('clamps absurd settings from a session file', async () => {
    const { normalizeProject } = await import('./defaults')
    const p = normalizeProject({
      design: { points: [null, { z: 'x', r: -5 }, { z: 1e9, r: 40, w: 0 }], shrinkage: 99, texture: { type: 'hack', count: 1e6 } },
      print: { pointsPerRev: 1e7, layerHeight: 0, feedrate: NaN, baseLayers: 500, startGcode: 42 },
    })
    expect(p.print.pointsPerRev).toBe(1440)
    expect(p.print.layerHeight).toBe(0.2)
    expect(p.print.feedrate).toBe(700)
    expect(p.print.baseLayers).toBe(20)
    expect(typeof p.print.startGcode).toBe('string')
    expect(p.design.shrinkage).toBe(40)
    expect(p.design.texture.type).toBe('none')
    expect(p.design.texture.count).toBe(200)
    expect(p.design.points.every((q) => Number.isFinite(q.z) && q.r >= 0.5 && q.w > 0)).toBe(true)
  })

  it('keeps huge jobs to a bounded size', () => {
    const p = cylinder(150, 1000)
    p.print.layerHeight = 0.2
    p.print.pointsPerRev = 1440
    p.print.baseLayers = 20
    p.print.baseSpacing = 0.5
    const t0 = Date.now()
    const tp = generateToolpath(p)
    expect(tp.count).toBeLessThan(1_700_000)
    expect(tp.warnings.some((w) => /reduced/.test(w.text))).toBe(true)
    expect(Date.now() - t0).toBeLessThan(10000)
  })

  it('a corrupted mesh in a session file is dropped', async () => {
    const { normalizeProject } = await import('./defaults')
    const p = normalizeProject({ design: { source: 'mesh', mesh: { name: 'x', height: 100, thetaSteps: 360, zSteps: 100, radii: 'AAAA' } } })
    expect(p.design.mesh).toBeNull()
    expect(p.design.source).toBe('revolve')
  })
})

describe('printer-safe output', () => {
  it('uses only characters and line shapes the reference file uses', async () => {
    const { generateGcode, gcodeFileName } = await import('./gcode')
    const p = cylinder()
    p.design.name = 'Pot (test) №2 100% ~ | ü'
    p.design.shrinkage = 13
    const g = generateGcode(p, generateToolpath(p))
    expect(/^[\x20-\x7e\n]*$/.test(g)).toBe(true)
    const body = g.replace(p.print.startGcode, '').replace(p.print.endGcode, '')
    expect(body).not.toMatch(/[%|~()]/)
    // Every motion line carries X, Y and Z (no split travel moves).
    for (const line of body.split('\n').filter((l) => l.startsWith('G1')))
      expect(line).toMatch(/^G1 F\d+ X-?[\d.]+ Y-?[\d.]+ Z[\d.]+( E[\d.]+)?$/)
    expect(gcodeFileName('Pot (test) №2', new Date(2026, 11, 9, 13, 5, 7))).toBe('Pot_test_No2_20261209_130507.gcode')
  })
})
