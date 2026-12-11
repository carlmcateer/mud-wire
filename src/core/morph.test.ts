import { describe, expect, it } from 'vitest'
import { defaultProject } from './defaults'
import { buildMorph, growSweep, morphPositions } from './morph'
import { polarize, type Loop } from './outline'
import { makeSurface } from './surface'
import type { Project } from './types'

/** A twisted square section with waves, no shrinkage. */
function twistedSquare(twist = 120): Project {
  const p = defaultProject()
  p.design.shrinkage = 0
  p.design.points = [
    { z: 0, r: 50, w: 1 },
    { z: 200, r: 50, w: 1 },
  ]
  const sq: Loop = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]
  p.design.source = 'section'
  p.design.section = { name: 'square', radii: polarize([sq]).radii, aspect: 1 }
  p.design.texture.type = 'waves'
  p.design.texture.amplitude = 3
  p.design.twist = { degrees: twist, easing: 'easeInOut' }
  return p
}

/** Angle (print space) and radius of the vertex at (i, j) of the morph output. */
function vertex(out: Float32Array, cols: number, i: number, j: number) {
  const o = (j * (cols + 1) + i) * 3
  const x = out[o]
  const y = -out[o + 2]
  return { a: Math.atan2(y, x), r: Math.hypot(x, y), z: out[o + 1] }
}

describe('showcase morph', () => {
  const cols = 72
  const rows = 40
  const s = makeSurface(twistedSquare())
  const m = buildMorph(s, cols, rows)
  const out = new Float32Array((rows + 1) * (cols + 1) * 3)

  it('ends exactly on the final textured, twisted surface', () => {
    morphPositions(m, 1, 1, out)
    for (const [i, j] of [[5, 10], [33, 25], [60, 40]]) {
      const v = vertex(out, cols, i, j)
      expect(v.r).toBeCloseTo(s.radius(v.a, v.z), 4)
    }
    expect(m.hasTexture && m.hasTwist).toBe(true)
  })

  it('starts on the plain form without twist', () => {
    morphPositions(m, 0, 0, out)
    const flat = makeSurface({ ...twistedSquare(0), design: { ...twistedSquare(0).design, texture: { ...twistedSquare(0).design.texture, type: 'none' } } })
    for (const [i, j] of [[5, 10], [33, 25], [60, 40]]) {
      const v = vertex(out, cols, i, j)
      expect(v.r).toBeCloseTo(flat.radius(v.a, v.z), 4)
    }
  })

  it('grows the texture from the foot up', () => {
    expect(growSweep(0, 0)).toBe(0)
    expect(growSweep(1, 1)).toBe(1)
    expect(growSweep(0.5, 0.1)).toBeGreaterThan(growSweep(0.5, 0.9))
  })

  it('knows when there is nothing to morph', () => {
    const p = defaultProject()
    const plain = buildMorph(makeSurface(p), 24, 10)
    expect(plain.hasTexture).toBe(false)
    expect(plain.hasTwist).toBe(false)
  })
})
