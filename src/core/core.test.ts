import { makeSurface } from './surface'
import { describe, expect, it } from 'vitest'
import { defaultProject as baseDefaultProject } from './defaults'
import { generateGcode } from './gcode'
import { evalNurbs, clampedKnots } from './nurbs'
import { buildProfile, radiusAt } from './profile'
import { generateToolpath, MoveKind } from './toolpath'
import type { Project } from './types'

/** The settings these tests were written against (before the first-run defaults followed the test print). */
function defaultProject() {
  const p = baseDefaultProject()
  p.design.shrinkage = 0
  p.print.nozzle = 4
  p.print.baseSpacing = 4
  p.print.baseFlow = 0.75
  p.print.basePattern = 'concentric'
  p.print.firstLayerHeight = p.print.layerHeight
  return p
}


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

  it('E per mm matches the calibration print (0.49 at 8 mm nozzle, 3.5 mm layers, flow 1)', () => {
    const p = cylinder()
    p.print.nozzle = 8
    const tp = generateToolpath(p)
    const i = tp.count - 400
    const d = Math.hypot(
      tp.pos[i * 3] - tp.pos[i * 3 - 3],
      tp.pos[i * 3 + 1] - tp.pos[i * 3 - 2],
      tp.pos[i * 3 + 2] - tp.pos[i * 3 - 1],
    )
    expect(tp.e[i] / d).toBeCloseTo(0.49, 2)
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

  it('migrates the old default k (0.05) to the calibrated value', async () => {
    const { normalizeProject } = await import('./defaults')
    expect(normalizeProject({ print: { extrusionK: 0.05 } }).print.extrusionK).toBe(0.0175)
    expect(normalizeProject({ print: { extrusionK: 0.03 } }).print.extrusionK).toBe(0.03)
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

describe('base', () => {
  const baseMoves = (tp: ReturnType<typeof generateToolpath>) => {
    const idx: number[] = []
    for (let i = 0; i < tp.count; i++) if (tp.kind[i] === MoveKind.Base) idx.push(i)
    return idx
  }
  const rAt = (tp: ReturnType<typeof generateToolpath>, i: number) => Math.hypot(tp.pos[i * 3], tp.pos[i * 3 + 1])

  it('fitted: each base layer follows the profile at its own height, with no move longer than 1.5 × spacing', () => {
    const p = defaultProject()
    p.design.texture.type = 'none'
    p.design.points = [
      { z: 0, r: 40, w: 1 },
      { z: 20, r: 60, w: 1 },
      { z: 100, r: 70, w: 1 },
    ]
    p.print.baseMode = 'fitted'
    const surface = makeSurface(p)
    const tp = generateToolpath(p, surface)
    const idx = baseMoves(tp)
    const h = p.print.layerHeight
    const edges: number[] = []
    for (let L = 1; L <= p.print.baseLayers; L++) {
      const layer = idx.filter((i) => Math.abs(tp.pos[i * 3 + 2] - L * h) < 1e-3)
      const edge = Math.max(...layer.map((i) => rAt(tp, i)))
      expect(edge).toBeCloseTo(surface.radius(0, L * h), 0)
      edges.push(edge)
    }
    // The profile flares out, so the base steps out layer by layer instead of stacking straight up.
    for (let i = 1; i < edges.length; i++) expect(edges[i]).toBeGreaterThan(edges[i - 1] + 0.5)
    for (const i of idx) {
      const d = Math.hypot(tp.pos[i * 3] - tp.pos[i * 3 - 3], tp.pos[i * 3 + 1] - tp.pos[i * 3 - 2])
      expect(d).toBeLessThanOrEqual(p.print.baseSpacing * 1.5 + 0.01)
    }
  })


  it('oversized: extends the margin past the wall, ends on the outer ring and lifts before the wall', () => {
    const p = cylinder(50, 80)
    p.print.baseMode = 'oversized'
    p.print.baseMargin = 20
    const tp = generateToolpath(p)
    const idx = baseMoves(tp)
    const last = idx[idx.length - 1]
    expect(rAt(tp, last)).toBeCloseTo(70, 0)
    expect(tp.stats.baseDiameter).toBeCloseTo(140, 0)
    expect(tp.stats.maxDiameter).toBeCloseTo(100, 0)
    // Between the base and the wall the nozzle rises above the base before moving in.
    const baseTop = p.print.baseLayers * p.print.layerHeight
    expect(tp.kind[last + 1]).toBe(MoveKind.Travel)
    expect(tp.pos[(last + 1) * 3 + 2]).toBeGreaterThan(baseTop + 4)
  })

  it('rings tween from a plain circle to the textured edge, with no gap wider than the spacing', async () => {
    const { baseRings, tweenShape } = await import('./toolpath')
    const smooth = (t: number) => 80 + 15 * Math.cos(3 * t)
    const tex = (t: number) => 3 * Math.sin(12 * t)
    const shape = tweenShape(smooth, tex)
    const s = 4
    const n = Math.ceil(98 / s)
    // Inner rings carry no texture: a scaled copy of the smooth form (a circle for a round form).
    const round = tweenShape(() => 80, tex)
    const r1 = Array.from({ length: 360 }, (_, k) => round(1 / n, (k / 360) * Math.PI * 2))
    expect(Math.max(...r1) - Math.min(...r1)).toBeLessThan(0.1)
    for (const stagger of [false, true]) {
      const pts = baseRings(shape, n, s, 1, stagger, () => 720)
      const [lx, ly] = pts[pts.length - 1]
      expect(Math.hypot(lx, ly)).toBeCloseTo(smooth(1) + tex(1), 3)
      for (let i = 1; i < pts.length; i++) expect(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])).toBeLessThanOrEqual(s * 1.5)
      for (const ray of [0.3, 1.7, 2.9, 4.4, 5.8]) {
        const radii = pts
          .filter(([x, y]) => x * Math.cos(ray) + y * Math.sin(ray) > 0 && Math.abs(-x * Math.sin(ray) + y * Math.cos(ray)) < 0.6)
          .map(([x, y]) => Math.hypot(x, y))
          .sort((a, b) => a - b)
        expect(radii.length).toBeGreaterThan(15)
        for (let i = 1; i < radii.length; i++) expect(radii[i] - radii[i - 1]).toBeLessThan(s * 1.1)
        expect(radii[radii.length - 1]).toBeGreaterThan(smooth(ray) + tex(ray) - 0.5)
      }
    }
  })

  it('line layer: one perimeter on the edge, then lines inside it no more than s apart', async () => {
    const { baseLines } = await import('./toolpath')
    const outer = (t: number) => 70 + 10 * Math.cos(2 * t) + 2 * Math.sin(20 * t)
    const s = 6
    const pieces = baseLines(outer, s, [outer(0.5) * Math.cos(0.5), outer(0.5) * Math.sin(0.5)], true, 360)
    const loop = pieces[0]
    for (let k = 0; k < loop.length; k += 7) {
      const [x, y] = loop[k]
      expect(Math.hypot(x, y)).toBeCloseTo(outer(Math.atan2(y, x)), 3)
    }
    expect(Math.atan2(loop[0][1], loop[0][0])).toBeCloseTo(0.5, 5)
    const fill = pieces.slice(1).flat()
    expect(fill.length).toBeGreaterThan(20)
    for (const [x, y] of fill) expect(Math.hypot(x, y)).toBeLessThan(outer(Math.atan2(y, x)) - s + 0.3)
    // A convex-ish shape fills in one back-and-forth run.
    expect(pieces.length).toBe(2)
    // Every fill move is short: along a line, or a turn along the edge; the jump in from the perimeter is ≤ 1.5 s.
    const first = pieces[1][0]
    const end = loop[loop.length - 1]
    expect(Math.hypot(first[0] - end[0], first[1] - end[1])).toBeLessThanOrEqual(s * 1.5)
  })

  it('alternate pattern: rings, lines, rings for 3 layers; base ends on its edge', () => {
    const p = cylinder(60, 80)
    p.print.basePattern = 'alternate'
    p.print.baseMode = 'fitted'
    const tp = generateToolpath(p)
    const h = p.print.layerHeight
    const perLayer = [1, 2, 3].map((L) => {
      const idx: number[] = []
      for (let i = 0; i < tp.count; i++) if (tp.kind[i] === MoveKind.Base && Math.abs(tp.pos[i * 3 + 2] - L * h) < 1e-3) idx.push(i)
      return idx
    })
    // Ring layers start or end at the centre; the line layer never visits it.
    const minR = (idx: number[]) => Math.min(...idx.map((i) => Math.hypot(tp.pos[i * 3], tp.pos[i * 3 + 1])))
    const s = p.print.baseSpacing
    expect(minR(perLayer[0])).toBeLessThan(s)
    expect(minR(perLayer[1])).toBeGreaterThan(s)
    expect(minR(perLayer[2])).toBeLessThan(s)
    const last = perLayer[2][perLayer[2].length - 1]
    expect(Math.hypot(tp.pos[last * 3], tp.pos[last * 3 + 1])).toBeCloseTo(60, 0)
  })


})

describe('first-run defaults', () => {
  it('start from the bottle and the last test-print settings', () => {
    const p = baseDefaultProject()
    expect(p.design.points.map((q) => q.r)).toEqual([60, 66, 30, 22, 26])
    expect(p.design.shrinkage).toBe(13)
    expect(p.design.texture.type).toBe('none')
    expect(p.print).toMatchObject({ nozzle: 8, layerHeight: 3.5, feedrate: 700, flow: 1, baseMode: 'oversized', baseMargin: 20, basePattern: 'alternate', baseSpacing: 8, baseFlow: 1, firstLayerHeight: 3.2 })
  })
})

describe('v0.4 checks', () => {
  it('mesh scaleR scales the radius', async () => {
    const p = defaultProject()
    // A simple mesh: a 50 mm radius cylinder grid, encoded like an import.
    const { encodeGrid } = await import('../import/mesh')
    const T = 16
    const Z = 4
    const grid = new Float32Array((Z + 1) * T).fill(50)
    p.design.source = 'mesh'
    p.design.mesh = { name: 'cyl', height: 100, thetaSteps: T, zSteps: Z, radii: encodeGrid(grid) }
    expect(makeSurface(p).plain(0, 50)).toBeCloseTo(50, 3)
    p.design.mesh = { ...p.design.mesh, scaleR: 1.5 }
    expect(makeSurface(p).plain(0, 50)).toBeCloseTo(75, 3)
    expect(makeSurface(p).maxR).toBeCloseTo(75, 3)
  })

  it('warns to remove the WASP 40100 shelf above 450 mm printed height only', () => {
    const shelf = (h: number) => {
      const p = cylinder(50, h)
      return generateToolpath(p).warnings.some((w) => w.text.includes('shelf'))
    }
    expect(shelf(440)).toBe(false)
    expect(shelf(460)).toBe(true)
  })

  it('nozzle presets: 8 mm is the tested print; others scale its layer height and set the line width', async () => {
    const { NOZZLE_PRESETS, nozzlePreset } = await import('./defaults')
    const p8 = NOZZLE_PRESETS.find((q) => q.nozzle === 8)!
    expect(p8).toMatchObject({ tested: true, layerHeight: 3.5, baseSpacing: 8, feedrate: 700, flow: 1 })
    expect(nozzlePreset(4)).toMatchObject({ nozzle: 4, layerHeight: 1.8, baseSpacing: 4 })
    expect(NOZZLE_PRESETS.filter((q) => q.tested).length).toBe(1)
  })

  it('bead preview skips travels and stays within its point budget', async () => {
    const { buildBead } = await import('./bead')
    const p = cylinder(50, 60)
    p.print.baseMode = 'oversized'
    const tp = generateToolpath(p)
    const bead = buildBead(tp, 4, 4, 3.5)
    // Every triangle's vertices are within one bead of the path (no bridges across travels).
    expect(bead.index.length).toBeGreaterThan(0)
    expect(bead.drawUpTo[tp.count - 1]).toBe(bead.index.length)
    expect(bead.thinned).toBe(false)
    const small = buildBead(tp, 4, 4, 3.5, 500)
    expect(small.thinned).toBe(true)
    expect(small.position.length / 3 / 8).toBeLessThanOrEqual(500 + 2 * 50)
    // Edges never span a lift-travel (> 30 mm).
    const P = bead.position
    for (let t = 0; t < bead.index.length; t += 3) {
      const a = bead.index[t] * 3
      const b = bead.index[t + 1] * 3
      expect(Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2])).toBeLessThan(30)
    }
  })
})

describe('loading', () => {
  it('a first visit (nothing saved) gets the default shrinkage; saved values are kept', async () => {
    const { normalizeProject } = await import('./defaults')
    expect(normalizeProject(undefined).design.shrinkage).toBe(13)
    expect(normalizeProject({ design: { shrinkage: 0 } }).design.shrinkage).toBe(0)
    expect(normalizeProject({ design: { shrinkage: 8 } }).design.shrinkage).toBe(8)
  })
})
