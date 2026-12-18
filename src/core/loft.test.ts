import { describe, expect, it } from 'vitest'
import { defaultProject, normalizeProject, sanitizePrint } from './defaults'
import { buildLoftField, customOf, linkedPoints, symDelete, symInsert, symMove, symmetrize, defaultLoft, isFlat, resetHeights, resetShape, degreeFor, interpolationWeights, makeSection, polarSection, sanitizeLoft, shapePoints } from './loft'
import { makeSurface } from './surface'
import { generateToolpath, MoveKind } from './toolpath'
import type { LoftData, Project } from './types'

/** A loft project with no shrinkage, no base and no texture, so heights and radii are easy to check. */
function loftProject(loft: LoftData = defaultLoft()): Project {
  const p = defaultProject()
  p.design.source = 'loft'
  p.design.loft = loft
  p.design.shrinkage = 0
  p.design.texture.type = 'none'
  p.print.baseLayers = 0
  p.print.layerHeight = 3
  p.print.nozzle = 6
  p.print.firstLayerHeight = 3
  p.print.pointsPerRev = 180
  return p
}

const circle = (dia: number) => ({ kind: 'ellipse' as const, w: dia, d: dia, rotate: 0 })
const TAU = Math.PI * 2

describe('loft sections', () => {
  it('scales shapes to their size', () => {
    for (const c of [1, 2, 3] as const) {
      const sec = makeSection(0, { kind: 'ellipse', w: 120, d: 80, rotate: 0 }, c)
      const pol = polarSection(sec, degreeFor(c), 720)
      expect(pol.starShaped).toBe(true)
      expect(pol.r[0]).toBeCloseTo(60, 0) // along +X
      expect(pol.r[180]).toBeCloseTo(40, 0) // along +Y
    }
    const sq = polarSection(makeSection(0, { kind: 'polygon', sides: 4, w: 100, d: 100, rounding: 0.2, rotate: 0 }, 2), 3, 720)
    expect(sq.starShaped).toBe(true)
  })

  it('adds tilt and wave as Z offsets', () => {
    const sec = makeSection(50, circle(100), 2)
    sec.wave = { count: 2, amp: 10, phase: 0 }
    const pol = polarSection(sec, 3, 720)
    expect(pol.off[0]).toBeCloseTo(10, 1)
    expect(pol.off[180]).toBeCloseTo(-10, 1)
    sec.wave.amp = 0
    sec.tilt = { deg: 10, dir: 0 }
    const tilted = polarSection(sec, 3, 720)
    expect(tilted.off[0]).toBeCloseTo(Math.tan((10 * Math.PI) / 180) * 50, 0)
    expect(tilted.off[360]).toBeCloseTo(-Math.tan((10 * Math.PI) / 180) * 50, 0)
  })

  it('flags a section that does not go round the axis', () => {
    const sec = makeSection(0, { kind: 'custom' }, 2)
    sec.points = [
      { x: 50, y: 0, dz: 0 },
      { x: 60, y: 10, dz: 0 },
      { x: 70, y: 0, dz: 0 },
      { x: 60, y: -10, dz: 0 },
    ]
    expect(polarSection(sec, 3, 720).starShaped).toBe(false)
  })
})

describe('loft interpolation', () => {
  it('passes through every section at each continuity', () => {
    const ts = [0, 0.3, 0.55, 1]
    for (const deg of [2, 3, 4]) {
      const J = 100
      const W = interpolationWeights(ts, deg, J)
      for (let i = 0; i < ts.length; i++) {
        const j = Math.round(ts[i] * J)
        if (Math.abs(j / J - ts[i]) > 1e-9) continue
        expect(W[j][i]).toBeCloseTo(1, 6)
      }
      // Weights sum to 1 (the curve through constant values is that constant).
      for (const w of W) expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6)
    }
  })

  it('builds a field through the sections', () => {
    const loft = defaultLoft()
    const F = buildLoftField(loft, 1)
    expect(F.monotonic).toBe(true)
    expect(F.badSections).toEqual([])
    expect(F.rAt(0, 0)).toBeCloseTo(50, 0)
    expect(F.rAt(0, 0.5)).toBeCloseTo(60, 0)
    expect(F.zAt(0, 0.5)).toBeCloseTo(100, 0)
    // The saddle: the rim is 5 mm up along ±X, 5 mm down along ±Y.
    expect(F.topAt(0)).toBeCloseTo(205, 0)
    expect(F.topAt(Math.PI / 2)).toBeCloseTo(195, 0)
    expect(F.tAt(0, F.zAt(0, 0.7))).toBeCloseTo(0.7, 2)
  })

  it('detects a fold', () => {
    const loft = defaultLoft()
    loft.sections[2].wave.amp = 0
    loft.sections[1].points = loft.sections[1].points.map((q) => ({ ...q, dz: 120 }))
    const F = buildLoftField(sanitizeLoft(loft)!, 1)
    expect(F.monotonic).toBe(false)
    const tp = generateToolpath(loftProject(sanitizeLoft(loft)!))
    expect(tp.warnings.some((w) => w.level === 'error' && /folds back/.test(w.text))).toBe(true)
  })
})

describe('loft data', () => {
  it('keeps the bottom section flat and sections apart', () => {
    const loft = defaultLoft()
    loft.sections[0].z = 30
    loft.sections[0].wave.amp = 20
    loft.sections[0].points[0].dz = 15
    loft.sections[2].z = 104
    const s = sanitizeLoft(loft)!
    expect(s.sections[0].z).toBe(0)
    expect(s.sections[0].points.every((q) => q.dz === 0)).toBe(true)
    expect(s.sections.every((sec, i) => i === 0 || sec.z >= s.sections[i - 1].z + 10)).toBe(true)
    expect(s.sections[0].wave.amp).toBe(0)
    expect(s.sections[2].z).toBe(110)
  })

  it('survives a save and load; old saves have no loft', () => {
    const p = loftProject()
    const back = normalizeProject(JSON.parse(JSON.stringify(p)))
    expect(back.design.source).toBe('loft')
    expect(back.design.loft).toEqual(p.design.loft)
    const old = normalizeProject({ design: { source: 'loft' } })
    expect(old.design.source).toBe('revolve')
    expect(old.design.loft).toBeNull()
  })

  it('regenerates missing points from the shape', () => {
    const loft = defaultLoft()
    loft.sections[1].points = []
    const s = sanitizeLoft(loft)!
    expect(s.sections[1].points).toEqual(shapePoints(s.sections[1].shape, degreeFor(s.continuity)))
  })
})

describe('loft toolpath', () => {
  it('prints a flat loft like a straight cylinder', () => {
    const loft: LoftData = { continuity: 2, sections: [makeSection(0, circle(100), 2), makeSection(150, circle(100), 2)] }
    const p = loftProject(loft)
    const tp = generateToolpath(p)
    const nominal = p.print.extrusionK * p.print.layerHeight * p.print.nozzle * p.print.flow
    const N = 180
    let checked = 0
    for (let i = 2 * N + 5; i < tp.count - 2 * N; i += 37) {
      if (tp.kind[i] !== MoveKind.Wall) continue
      const len = Math.hypot(tp.pos[i * 3] - tp.pos[i * 3 - 3], tp.pos[i * 3 + 1] - tp.pos[i * 3 - 2], tp.pos[i * 3 + 2] - tp.pos[i * 3 - 1])
      expect(tp.e[i] / len / nominal).toBeCloseTo(1, 2)
      expect(Math.hypot(tp.pos[i * 3], tp.pos[i * 3 + 1])).toBeCloseTo(50, 0)
      checked++
    }
    expect(checked).toBeGreaterThan(50)
    expect(tp.warnings.filter((w) => w.level === 'error')).toEqual([])
  })

  it('starts flat, follows the saddle and puts more clay where layers are thicker', () => {
    const p = loftProject()
    const tp = generateToolpath(p)
    const N = 180
    const nominal = p.print.extrusionK * p.print.layerHeight * p.print.nozzle * p.print.flow
    const z = (i: number) => tp.pos[i * 3 + 2]
    // First lap: flat at the first layer height.
    for (let i = 1; i <= N; i++) expect(z(i)).toBeCloseTo(p.print.firstLayerHeight, 4)
    // Last lap: on the saddle rim, 5 mm above the mean along ±X and 5 mm below along ±Y.
    let hi = -Infinity
    let lo = Infinity
    for (let i = tp.count - N; i < tp.count; i++) {
      hi = Math.max(hi, z(i))
      lo = Math.min(lo, z(i))
    }
    expect(hi).toBeCloseTo(205, 0)
    expect(lo).toBeCloseTo(195, 0)
    // Near the top, thickness (and E per mm) varies round each lap: the crests get thicker layers.
    const top = tp.count - 3 * N
    const flows: number[] = []
    for (let i = top; i < top + N; i++) {
      const len = Math.hypot(tp.pos[i * 3] - tp.pos[i * 3 - 3], tp.pos[i * 3 + 1] - tp.pos[i * 3 - 2], tp.pos[i * 3 + 2] - tp.pos[i * 3 - 1])
      flows.push(tp.e[i] / len / nominal)
    }
    expect(Math.max(...flows)).toBeGreaterThan(1.02)
    expect(Math.min(...flows)).toBeLessThan(0.98)
    // Same total height of clay as the mean: thickness averages to one layer.
    const mean = flows.reduce((a, b) => a + b, 0) / flows.length
    expect(mean).toBeGreaterThan(0.95)
    expect(mean).toBeLessThan(1.05)
  })

  it('E per mm follows the gap down to the lap below', () => {
    const p = loftProject()
    const tp = generateToolpath(p)
    const N = 180
    const nominal = p.print.extrusionK * p.print.layerHeight * p.print.nozzle * p.print.flow
    for (let i = 5 * N; i < tp.count - 2 * N; i += 53) {
      const len = Math.hypot(tp.pos[i * 3] - tp.pos[i * 3 - 3], tp.pos[i * 3 + 1] - tp.pos[i * 3 - 2], tp.pos[i * 3 + 2] - tp.pos[i * 3 - 1])
      const gap = tp.pos[i * 3 + 2] - tp.pos[(i - N) * 3 + 2]
      expect(tp.e[i] / len / nominal).toBeCloseTo(gap / p.print.layerHeight, 2)
    }
  })

  it('warns about steep tilt and thin or thick layers', () => {
    const loft = defaultLoft()
    loft.sections[2].wave = { count: 3, amp: 70, phase: 0 }
    const tp = generateToolpath(loftProject(loft))
    expect(tp.warnings.some((w) => /tilt up to/.test(w.text))).toBe(true)
    expect(tp.warnings.some((w) => /thin to/.test(w.text))).toBe(true)
    expect(tp.warnings.some((w) => /thicken to/.test(w.text))).toBe(true)
    const gentle = generateToolpath(loftProject())
    expect(gentle.warnings.filter((w) => /tilt|thin to|thicken/.test(w.text))).toEqual([])
  })

  it('reports the layer height range and warns by the limits', () => {
    const p = loftProject()
    const tp = generateToolpath(p)
    const r = tp.stats.layers!
    expect(r.min).toBeLessThan(p.print.layerHeight)
    expect(r.max).toBeGreaterThan(p.print.layerHeight)
    expect(r.lo).toBeCloseTo(0.25 * p.print.layerHeight, 6)
    expect(r.hi).toBeCloseTo(2 * p.print.layerHeight, 6)
    expect(tp.warnings.filter((w) => /thin to|thicken/.test(w.text))).toEqual([])
    // Tighten the limits to just round the set height: both warnings appear, in mm.
    // (Even spacing: fitted laps would keep the thick side under 101 %.)
    p.print.loftSpacing = 'even'
    p.print.maxLayerPct = 101
    p.print.minLayerPct = 95
    const tight = generateToolpath(p)
    expect(tight.warnings.find((w) => /thicken to/.test(w.text))?.level).toBe('warn')
    expect(tight.warnings.find((w) => /thin to/.test(w.text))?.text).toMatch(/mm \(\d+ % of the layer height; limit 95 %/)
    // A plain revolve has no range.
    expect(generateToolpath(defaultProject()).stats.layers).toBeUndefined()
  })

  it('errors when a layer is thicker than the nozzle', () => {
    const loft = defaultLoft()
    loft.sections[2].wave = { count: 3, amp: 70, phase: 0 }
    const p = loftProject(loft)
    const tp = generateToolpath(p)
    expect(tp.stats.layers!.max).toBeGreaterThan(p.print.nozzle)
    expect(tp.warnings.find((w) => /thicken to/.test(w.text))?.level).toBe('error')
  })

  /** Like the first test print: a flat bottom section, then a section tilted hard, so one side climbs slowly. */
  const tiltedLoft = (): LoftData => {
    const sections = [makeSection(0, circle(120), 2), makeSection(110, circle(120), 2), makeSection(230, circle(120), 2)]
    sections[1].tilt = { deg: 40, dir: 90 }
    sections[2].tilt = { deg: 0, dir: 90 }
    return { continuity: 2, sections }
  }
  const gapStats = (p: Project) => {
    p.print.layerHeight = 3.5
    p.print.nozzle = 8
    p.print.firstLayerHeight = 3.2
    return generateToolpath(p)
  }

  /** Gaps down to the lap below at every wall point past the first lap. */
  const gapsOf = (tp: ReturnType<typeof generateToolpath>, N: number) => {
    let first = 1
    while (tp.kind[first] !== MoveKind.Wall) first++
    const g: number[] = []
    for (let i = first + 2 * N; i < tp.count - N; i++) g.push(tp.pos[i * 3 + 2] - tp.pos[(i - N) * 3 + 2])
    return g
  }

  it('balances the laps where the loft climbs unevenly, inside the upper limit', () => {
    const even = loftProject(tiltedLoft())
    even.print.loftSpacing = 'even'
    const fit = loftProject(tiltedLoft())
    const a = gapsOf(gapStats(even), 180)
    const b = gapsOf(gapStats(fit), 180)
    const thin = (g: number[]) => g.filter((v) => v < 0.5 * 3.5).length / g.length
    expect(thin(a)).toBeGreaterThan(0.05)
    expect(thin(b)).toBeLessThan(thin(a) * 0.75)
    expect(Math.max(...b)).toBeLessThanOrEqual(7 + 0.05)
    expect(gapStats(fit).warnings.some((w) => /thicken to/.test(w.text))).toBe(false)
    // Fewer, fuller laps.
    expect(gapStats(fit).stats.revolutions).toBeLessThan(gapStats(even).stats.revolutions)
  })

  it('spaces a straight loft evenly in either mode', () => {
    const loft: LoftData = { continuity: 2, sections: [makeSection(0, circle(100), 2), makeSection(150, circle(100), 2)] }
    const fit = gapsOf(generateToolpath(loftProject(loft)), 180)
    for (const v of fit) expect(v).toBeCloseTo(3, 1)
  })

  it('keeps E per second steady by changing the feed, within its limits', () => {
    const p = loftProject(tiltedLoft())
    p.print.loftSpacing = 'even'
    const tp = gapStats(p)
    const N = 180
    const F = p.print.feedrate
    let checked = 0
    for (let i = 3 * N; i < tp.count - 2 * N; i += 41) {
      if (tp.kind[i] !== MoveKind.Wall) continue
      const len = Math.hypot(tp.pos[i * 3] - tp.pos[i * 3 - 3], tp.pos[i * 3 + 1] - tp.pos[i * 3 - 2], tp.pos[i * 3 + 2] - tp.pos[i * 3 - 1])
      const rate = (tp.e[i] / len) * tp.feed[i]
      const nominal = p.print.extrusionK * p.print.layerHeight * p.print.nozzle * p.print.flow * F
      expect(tp.feed[i]).toBeGreaterThanOrEqual(F * 0.5 - 1e-3)
      expect(tp.feed[i]).toBeLessThanOrEqual(F * 2.5 + 1e-3)
      if (tp.feed[i] > F * 0.5 + 1 && tp.feed[i] < F * 2.5 - 1) {
        expect(rate / nominal).toBeCloseTo(1, 2)
        checked++
      }
    }
    expect(checked).toBeGreaterThan(20)
    expect(tp.stats.loftFeed!.max).toBeGreaterThan(F)
    p.print.steadyFlow = false
    const fixed = gapStats(p)
    expect(fixed.stats.loftFeed).toEqual({ min: F, max: F })
  })

  it('clamps and fills in the layer limits', () => {
    expect(sanitizePrint({}).minLayerPct).toBe(25)
    expect(sanitizePrint({}).maxLayerPct).toBe(200)
    expect(sanitizePrint({ minLayerPct: 0, maxLayerPct: 9999 })).toMatchObject({ minLayerPct: 5, maxLayerPct: 400 })
    expect(sanitizePrint({})).toMatchObject({ loftSpacing: 'fit', steadyFlow: true, minFeedPct: 50, maxFeedPct: 250 })
    expect(sanitizePrint({ loftSpacing: 'even', steadyFlow: false, maxFeedPct: 1 })).toMatchObject({ loftSpacing: 'even', steadyFlow: false, maxFeedPct: 100 })
  })

  it('works with a base and a texture', () => {
    const p = loftProject()
    p.print.baseLayers = 3
    p.design.texture.type = 'waves'
    p.design.texture.amplitude = 3
    const tp = generateToolpath(p)
    expect(tp.stats.baseLayers).toBe(3)
    expect(tp.warnings.filter((w) => w.level === 'error')).toEqual([])
    const s = makeSurface(p)
    expect(s.topAt(0)).toBeCloseTo(205, 0)
    // 12 waves round: the first crest is at 1/48 of a turn.
    expect(s.radius(TAU / 48, 100) - s.plain(TAU / 48, 100)).toBeCloseTo(3, 0)
  })
})

describe('loft reset', () => {
  it('puts hand-edited points back on the shape they came from', () => {
    const loft = defaultLoft()
    const sec = loft.sections[1]
    const original = sec.points
    const edited = { ...sec, shape: customOf(sec), points: sec.points.map((q, i) => (i === 2 ? { ...q, x: q.x + 30 } : q)) }
    expect(edited.shape).toEqual({ kind: 'custom', from: sec.shape })
    // Editing again keeps the original shape, and it survives a save and load.
    const again = { ...edited, shape: customOf(edited) }
    expect(again.shape).toEqual(edited.shape)
    const loaded = sanitizeLoft({ ...loft, sections: [loft.sections[0], again, loft.sections[2]] })!
    expect(loaded.sections[1].shape).toEqual(edited.shape)
    const back = resetShape(loaded.sections[1], loft.continuity)
    expect(back.shape).toEqual(sec.shape)
    expect(back.points).toEqual(original)
  })

  it('flattens the heights', () => {
    const top = defaultLoft().sections[2]
    const bumped = { ...top, tilt: { deg: 8, dir: 90 }, points: top.points.map((q, i) => (i === 0 ? { ...q, dz: 12 } : q)) }
    expect(isFlat(bumped)).toBe(false)
    const flat = resetHeights(bumped)
    expect(isFlat(flat)).toBe(true)
    expect(flat.points.map((q) => [q.x, q.y])).toEqual(top.points.map((q) => [q.x, q.y]))
  })
})

describe('loft symmetry', () => {
  /** True if the points map onto themselves under every rotation (and mirror) of the symmetry. */
  const isSymmetric = (pts: { x: number; y: number; dz: number }[], order: number, mirror: boolean) => {
    const has = (x: number, y: number, dz: number) => pts.some((p) => Math.hypot(p.x - x, p.y - y) < 0.5 && Math.abs(p.dz - dz) < 0.05)
    return pts.every((p) =>
      Array.from({ length: order }, (_, k) => (k * TAU) / order).every((a) => {
        const c = Math.cos(a)
        const s = Math.sin(a)
        const rot = has(p.x * c - p.y * s, p.x * s + p.y * c, p.dz)
        // Mirror across the 0° line, then rotate.
        const mir = !mirror || has(p.x * c + p.y * s, p.x * s - p.y * c, p.dz)
        return rot && mir
      }),
    )
  }
  const circle8 = () => makeSection(0, circle(100), 2).points

  it('keeps an already symmetric circle as it is', () => {
    const pts = circle8()
    expect(symmetrize(pts, { order: 2, mirror: true })).toEqual(pts)
    expect(symmetrize(pts, { order: 4, mirror: true })).toEqual(pts)
  })

  it('rebuilds a lopsided section from its first slice', () => {
    const pts = circle8().map((p, i) => (i === 5 ? { ...p, x: p.x * 1.5, y: p.y * 1.5 } : p))
    const out = symmetrize(pts, { order: 2, mirror: true })
    expect(isSymmetric(out, 2, true)).toBe(true)
    expect(out).toEqual(circle8())
  })

  it('moves every copy of a point, in plan and in height', () => {
    for (const sym of [
      { order: 3, mirror: true },
      { order: 4, mirror: false },
      { order: 1, mirror: true },
    ]) {
      const pts = symmetrize(makeSection(0, { kind: 'polygon', sides: 6, w: 100, d: 100, rounding: 0.4, rotate: 0 }, 2).points, sym)
      expect(isSymmetric(pts, sym.order, sym.mirror)).toBe(true)
      const i = 3
      const p = pts[i]
      const { points, index } = symMove(pts, i, { x: p.x * 1.2 + 3, y: p.y * 1.2, dz: 7 }, sym)
      expect(points.length).toBe(pts.length)
      expect(isSymmetric(points, sym.order, sym.mirror)).toBe(true)
      expect(points[index].dz).toBe(7)
      expect(linkedPoints(points, index, sym).length).toBeGreaterThan(1)
      expect(points.filter((q) => q.dz === 7).length).toBe(linkedPoints(points, index, sym).length)
    }
  })

  it('a point on a mirror line stays one point when dragged along it', () => {
    const sym = { order: 3, mirror: true }
    const pts = symmetrize(circle8(), sym)
    const i = pts.findIndex((q) => Math.abs(q.y) < 1e-6 && q.x > 0)
    const { points } = symMove(pts, i, { x: pts[i].x + 30, y: 0.4, dz: 0 }, sym)
    expect(points.length).toBe(pts.length)
    expect(isSymmetric(points, 3, true)).toBe(true)
  })

  it('adds and removes points with their copies', () => {
    const sym = { order: 3, mirror: true }
    const pts = symmetrize(circle8(), sym)
    const added = symInsert(pts, 40, 20, 0, sym)!
    expect(isSymmetric(added, 3, true)).toBe(true)
    expect(added.length).toBe(pts.length + 6)
    const i = added.findIndex((q) => Math.hypot(q.x - 40, q.y - 20) < 1)
    const removed = symDelete(added, i, sym)!
    expect(removed.length).toBe(pts.length)
  })

  it('reshaping a symmetric section keeps it symmetric', () => {
    const sec = { ...makeSection(50, circle(100), 2), symmetry: { order: 2, mirror: true } }
    const pent = resetShape({ ...sec, shape: { kind: 'custom' as const, from: { kind: 'polygon' as const, sides: 5, w: 100, d: 100, rounding: 0.2, rotate: 0 } } }, 2)
    expect(isSymmetric(pent.points, 2, true)).toBe(true)
  })
})
