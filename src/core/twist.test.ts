import { describe, expect, it } from 'vitest'
import { defaultProject, normalizeProject } from './defaults'
import { makeSurface, twistEase } from './surface'
import { attractorDistance, attractorFactor } from './textures'
import { polarize, type Loop } from './outline'
import type { Attractor, Project } from './types'

/** A plain cylinder (r 50, 200 tall) with no shrinkage, so design and printed mm match. */
function cylinder(): Project {
  const p = defaultProject()
  p.design.shrinkage = 0
  p.design.points = [
    { z: 0, r: 50, w: 1 },
    { z: 200, r: 50, w: 1 },
  ]
  return p
}

/** The same with a square section. */
function squareSection(): Project {
  const p = cylinder()
  const sq: Loop = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]
  p.design.source = 'section'
  p.design.section = { name: 'square', radii: polarize([sq]).radii, aspect: 1 }
  return p
}

const att = (a: Partial<Attractor>): Attractor => ({
  id: 'a',
  kind: 'point',
  x: 50,
  z: 100,
  x2: 150,
  z2: 100,
  angle: 0,
  radius: 30,
  effect: 'grow',
  strength: 100,
  ...a,
})

describe('twist', () => {
  it('easing curves start at 0 and end at 1', () => {
    for (const e of ['linear', 'easeIn', 'easeOut', 'easeInOut'] as const) {
      expect(twistEase(e)(0)).toBeCloseTo(0)
      expect(twistEase(e)(1)).toBeCloseTo(1)
    }
    expect(twistEase('linear')(0.5)).toBeCloseTo(0.5)
    expect(twistEase('easeIn')(0.5)).toBeCloseTo(0.25)
    expect(twistEase('easeOut')(0.5)).toBeCloseTo(0.75)
  })

  it('turns a section by the full twist at the top and not at all at the bottom', () => {
    const flat = makeSurface(squareSection())
    const p = squareSection()
    p.design.twist = { degrees: 90, easing: 'linear' }
    const tw = makeSurface(p)
    const q = Math.PI / 2
    for (const th of [0.1, 0.7, 2]) {
      expect(tw.radius(th, 0)).toBeCloseTo(flat.radius(th, 0), 6)
      expect(tw.radius(th, 200)).toBeCloseTo(flat.radius(th - q, 200), 6)
      expect(tw.radius(th, 100)).toBeCloseTo(flat.radius(th - q / 2, 100), 6)
    }
  })

  it('does nothing to a round form without texture', () => {
    const p = cylinder()
    p.design.twist = { degrees: 180, easing: 'easeInOut' }
    const s = makeSurface(p)
    expect(s.radius(1, 120)).toBeCloseTo(makeSurface(cylinder()).radius(1, 120), 9)
  })

  it('spirals the texture of a round form', () => {
    const p = cylinder()
    p.design.texture.type = 'waves'
    p.design.texture.count = 4
    const flat = makeSurface(p)
    p.design.twist = { degrees: 45, easing: 'linear' }
    const s = makeSurface(p)
    expect(s.radius(1, 200)).toBeCloseTo(flat.radius(1 - Math.PI / 4, 200), 6)
  })

  it('reports the sideways slide of a twisted square as overhang', () => {
    const p = squareSection()
    p.design.twist = { degrees: 360, easing: 'linear' }
    expect(makeSurface(p).maxOverhang).toBeGreaterThan(makeSurface(squareSection()).maxOverhang + 5)
  })
})

describe('attractors', () => {
  it('measures point and plane distances', () => {
    expect(attractorDistance(att({}), 50, 0, 100)).toBeCloseTo(0)
    expect(attractorDistance(att({ angle: 90 }), 0, 50, 110)).toBeCloseTo(10)
    // A horizontal line is a horizontal plane: distance is the height difference, all the way round.
    const ring = att({ kind: 'plane', x: -100, z: 80, x2: 100, z2: 80 })
    expect(attractorDistance(ring, 50, 0, 100)).toBeCloseTo(20)
    expect(attractorDistance(ring, -30, -40, 60)).toBeCloseTo(20)
    // A vertical line at x = 20 is the plane x = 20.
    const wall = att({ kind: 'plane', x: 20, z: 0, x2: 20, z2: 200 })
    expect(attractorDistance(wall, 50, 33, 140)).toBeCloseTo(30)
  })

  it('grows the texture near a grow attractor and keeps the outside level away from it', () => {
    const p = cylinder()
    const t = p.design.texture
    expect(attractorFactor(t, 0, 100, 50)).toBe(1)
    t.attractors = [att({})]
    t.attractorOutside = 20
    expect(attractorFactor(t, 0, 100, 50)).toBeCloseTo(1)
    expect(attractorFactor(t, Math.PI, 100, 50)).toBeCloseTo(0.2)
    const mid = attractorFactor(t, 0, 115, 50)
    expect(mid).toBeGreaterThan(0.2)
    expect(mid).toBeLessThan(1)
  })

  it('fades the texture near a fade attractor', () => {
    const p = cylinder()
    p.design.texture.type = 'waves'
    p.design.texture.amplitude = 4
    // A horizontal plane at z = 100 fades every lap at that height.
    p.design.texture.attractors = [att({ kind: 'plane', x: -100, x2: 100, effect: 'fade', strength: 75 })]
    const s = makeSurface(p)
    const plainCyl = makeSurface(cylinder())
    const th = Math.PI / 24 // a wave peak (12 waves)
    expect(s.radius(th, 100) - plainCyl.radius(th, 100)).toBeCloseTo(1, 3) // 4 mm × 0.25
    expect(s.radius(th + Math.PI, 100) - plainCyl.radius(th + Math.PI, 100)).toBeCloseTo(1, 3)
    // Beyond the 30 mm radius: untouched.
    expect(s.radius(th, 150) - plainCyl.radius(th, 150)).toBeCloseTo(4, 3)
  })

  it('loads old files without twist or attractors and clamps bad values', () => {
    const p = normalizeProject({ design: { texture: { type: 'waves' } } })
    expect(p.design.twist).toEqual({ degrees: 0, easing: 'linear' })
    expect(p.design.texture.attractors).toEqual([])
    const q = normalizeProject({
      design: {
        twist: { degrees: 5000, easing: 'wobble' },
        texture: { attractors: [{ kind: 'plane', radius: -5, strength: 400, effect: 'fade' }, null], attractorOutside: 300 },
      },
    })
    expect(q.design.twist).toEqual({ degrees: 720, easing: 'linear' })
    expect(q.design.texture.attractors).toHaveLength(1)
    expect(q.design.texture.attractors[0]).toMatchObject({ kind: 'plane', radius: 1, strength: 100, effect: 'fade' })
    expect(q.design.texture.attractorOutside).toBe(100)
  })
})
