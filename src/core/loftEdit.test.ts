import { describe, expect, it } from 'vitest'
import { defaultLoft, sanitizeLoft, symmetrize } from './loft'
import { editPos, pivotOf, sectionRefs, transformLoft } from './loftEdit'

describe('gumball edits', () => {
  it('moves picked points along an axis, in plan and in height', () => {
    const loft = defaultLoft()
    const refs = [
      { s: 1, i: 0 },
      { s: 2, i: 0 },
    ]
    const { loft: out, refs: back } = transformLoft(loft, refs, { move: [5, 0, 7] }, pivotOf(loft, refs))
    expect(back).toEqual(refs)
    expect(out.sections[1].points[0].x).toBeCloseTo(loft.sections[1].points[0].x + 5, 6)
    expect(out.sections[1].points[0].dz).toBeCloseTo(7, 6)
    expect(out.sections[1].z).toBe(100) // only one point: the section stays put
    expect(out.sections[1].shape.kind).toBe('custom')
    expect(out.sections[1].points[1]).toEqual(loft.sections[1].points[1])
  })

  it('moves a whole section up, between its neighbours', () => {
    const loft = defaultLoft()
    const refs = sectionRefs(loft, 1)
    const up = transformLoft(loft, refs, { move: [0, 0, 30] }, pivotOf(loft, refs)).loft
    expect(up.sections[1].z).toBe(130)
    expect(up.sections[1].points.every((p) => p.dz === 0)).toBe(true)
    expect(up.sections[1].shape.kind).toBe('ellipse')
    const tooFar = transformLoft(loft, refs, { move: [0, 0, 500] }, pivotOf(loft, refs)).loft
    expect(tooFar.sections[1].z).toBe(190)
    expect(tooFar.sections[1].points.every((p) => p.dz === 0)).toBe(true) // the shape doesn't stretch past the stop
    const offs = transformLoft(loft, refs, { move: [0, 0, 8] }, pivotOf(loft, refs), { offsetsOnly: true }).loft
    expect(offs.sections[1].z).toBe(100)
    expect(offs.sections[1].points.every((p) => p.dz === 8)).toBe(true)
    const odd = transformLoft(loft, refs, { move: [0, 0, 12.345] }, pivotOf(loft, refs)).loft
    expect(odd.sections[1].z).toBe(112.3)
    expect(odd.sections[1].points.every((p) => p.dz === 0)).toBe(true) // rounding the height doesn't leak into dz
    expect(sanitizeLoft(tooFar)!.sections.map((s) => s.z)).toEqual([0, 190, 200])
  })

  it('tilts a section by rotating it about a plan axis', () => {
    const loft = defaultLoft()
    const refs = sectionRefs(loft, 1)
    const c = pivotOf(loft, refs)
    const out = transformLoft(loft, refs, { rotate: { axis: 1, rad: (10 * Math.PI) / 180 } }, c).loft
    // Rotating about Y lifts −X and lowers +X (right-handed: x → x cos − ... z sin).
    const right = out.sections[1].points.find((p) => Math.abs(p.y) < 1 && p.x > 0)!
    const left = out.sections[1].points.find((p) => Math.abs(p.y) < 1 && p.x < 0)!
    expect(right.dz).toBeLessThan(-5)
    expect(left.dz).toBeGreaterThan(5)
    expect(out.sections[1].z).toBeCloseTo(100, 0)
  })

  it('scales picked points about their middle', () => {
    const loft = defaultLoft()
    const refs = sectionRefs(loft, 2)
    const out = transformLoft(loft, refs, { scale: [1.5, 1, 1] }, pivotOf(loft, refs)).loft
    const w = (pts: { x: number }[]) => Math.max(...pts.map((p) => p.x)) - Math.min(...pts.map((p) => p.x))
    expect(w(out.sections[2].points)).toBeCloseTo(w(loft.sections[2].points) * 1.5, 1)
  })

  it('keeps symmetric sections symmetric, and turns their pattern with a whole-section rotation', () => {
    const loft = defaultLoft()
    const sym = { order: 3, mirror: true }
    loft.sections[1] = { ...loft.sections[1], symmetry: sym, points: symmetrize(loft.sections[1].points, sym) }
    const one = [{ s: 1, i: 0 }]
    const moved = transformLoft(loft, one, { move: [20, 0, 5] }, editPos(loft, one[0])).loft.sections[1]
    expect(moved.points.length).toBe(loft.sections[1].points.length)
    expect(moved.points.filter((p) => p.dz === 5).length).toBe(3)
    const all = sectionRefs(loft, 1)
    const turned = transformLoft(loft, all, { rotate: { axis: 2, rad: Math.PI / 6 } }, [0, 0, 100])
    expect(turned.loft.sections[1].symmetry!.angle).toBeCloseTo(30, 6)
    const again = sanitizeLoft(turned.loft)!
    expect(again.sections[1].symmetry!.angle).toBeCloseTo(30, 6)
  })

  it('stretching a whole symmetric section switches its symmetry off; growing it evenly keeps it', () => {
    const base = defaultLoft()
    const sec = { ...base.sections[1], symmetry: { order: 3, mirror: true } }
    const loft = { ...base, sections: base.sections.map((s, i) => (i === 1 ? { ...sec, points: symmetrize(sec.points, sec.symmetry) } : s)) }
    const refs = sectionRefs(loft, 1)
    const c = pivotOf(loft, refs)
    const n = loft.sections[1].points.length
    const wide = transformLoft(loft, refs, { scale: [1.3, 1, 1] }, c).loft.sections[1]
    expect(wide.symmetry).toBeUndefined()
    expect(wide.points.length).toBe(n)
    const big = transformLoft(loft, refs, { scale: [1.3, 1.3, 1] }, c).loft.sections[1]
    expect(big.symmetry).toEqual({ order: 3, mirror: true })
    expect(big.points.length).toBe(n)
  })
})
