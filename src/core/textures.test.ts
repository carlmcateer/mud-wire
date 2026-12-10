import { describe, expect, it } from 'vitest'
import { defaultProject, normalizeProject, sanitizeTexture } from './defaults'
import { bubblesAround, gradientWeight, textureMaxOffset, textureOffset, type TextureContext } from './textures'
import { generateToolpath, MoveKind } from './toolpath'
import type { TextureSettings } from './types'

const tex = (p: Partial<TextureSettings>): TextureSettings => sanitizeTexture({ ...defaultProject().design.texture, ...p })
const ctx = (z: number, extra: Partial<TextureContext> = {}): TextureContext => ({ z, layer: z / 3.5, height: 200, circumference: 400, ...extra })
/** A w × h greyscale picture from a pixel function. */
const img = (w: number, h: number, f: (x: number, y: number) => number) => {
  let s = ''
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) s += String.fromCharCode(f(x, y))
  return { name: 'test.png', w, h, data: btoa(s) }
}

describe('wall start', () => {
  it('ramps the first spiral lap up from nothing instead of laying a full bead on the flat lap', () => {
    const p = defaultProject()
    p.print.baseLayers = 0
    p.print.pointsPerRev = 100
    p.design.shrinkage = 0
    p.print.firstLayerHeight = p.print.layerHeight
    p.design.points = [{ z: 0, r: 40, w: 1 }, { z: 50, r: 40, w: 1 }, { z: 100, r: 40, w: 1 }]
    const tp = generateToolpath(p)
    const N = 100
    const ePerMm = (i: number) => {
      const d = Math.hypot(tp.pos[i * 3] - tp.pos[i * 3 - 3], tp.pos[i * 3 + 1] - tp.pos[i * 3 - 2], tp.pos[i * 3 + 2] - tp.pos[i * 3 - 1])
      return tp.e[i] / d
    }
    const full = ePerMm(N) // the flat lap
    // Points 1..N are the flat lap; the spiral starts at N + 1.
    expect(ePerMm(N + 1)).toBeLessThan(full * 0.05)
    expect(ePerMm(N + N / 2)).toBeCloseTo(full * 0.5, 2)
    expect(ePerMm(2 * N)).toBeCloseTo(full, 3)
    expect(ePerMm(2 * N + 10)).toBeCloseTo(full, 3)
    // In all: the flat lap, the spiral and the rim taper add up to exactly one bead per layer of height.
    let e = 0
    for (let i = 0; i < tp.count; i++) if (tp.kind[i] === MoveKind.Wall) e += tp.e[i]
    const lapLen = 2 * Math.PI * 40
    const layers = tp.stats.height / p.print.layerHeight
    expect(e / (full * lapLen)).toBeCloseTo(layers, 1)
  })
})

describe('textures', () => {
  it('bubbles peak at the cell centre, are flat between, and stagger alternate rows', () => {
    const t = tex({ type: 'bubbles', amplitude: 4, bubbleWidth: 10, bubbleHeight: 10 })
    const n = bubblesAround(t, 400)
    expect(n).toBe(40)
    const cell = (2 * Math.PI) / n
    expect(textureOffset(t, cell / 2, ctx(5))).toBeCloseTo(4)
    expect(textureOffset(t, 0, ctx(5))).toBeCloseTo(0)
    // Row 1 is shifted half a cell: its centres sit where row 0's gaps are.
    expect(textureOffset(t, 0, ctx(15))).toBeCloseTo(4)
    expect(textureOffset(t, cell / 2, ctx(15))).toBeCloseTo(0)
  })

  it('alternative cells are squarer than waves and swap every N layers', () => {
    const t = tex({ type: 'alternative', amplitude: 3, count: 18, everyNLayers: 3 })
    const th = (2 * Math.PI) / 18 / 8 // an eighth of a cell in: a sine is at 0.71, the square wave higher
    const a = textureOffset(t, th, ctx(1.5 * 3.5))
    expect(a).toBeGreaterThan(3 * 0.9)
    const b = textureOffset(t, th, ctx(4.5 * 3.5))
    expect(b).toBeCloseTo(-a, 5)
  })

  it('image: black pushes out by the amplitude, white not at all; invert swaps them', () => {
    // Left half black, right half white.
    const im = img(4, 4, (x) => (x < 2 ? 0 : 255))
    const t = tex({ type: 'image', amplitude: 2, image: im, imageFit: 'wrap' })
    expect(textureOffset(t, 0.1, ctx(100))).toBeCloseTo(2)
    expect(textureOffset(t, Math.PI * 1.9, ctx(100))).toBeCloseTo(0)
    const inv = { ...t, imageInvert: true }
    expect(textureOffset(inv, 0.1, ctx(100))).toBeCloseTo(0)
    expect(textureMaxOffset({ ...t, image: null })).toBe(0)
  })

  it('image without repeat leaves the wall smooth outside the picture', () => {
    const t = tex({ type: 'image', amplitude: 2, image: img(4, 4, () => 0), imageScale: 50, imageRepeatX: false, imageRepeatY: false })
    expect(textureOffset(t, 0.1, ctx(50))).toBeCloseTo(2)
    expect(textureOffset(t, 0.1, ctx(150))).toBe(0)
    expect(textureOffset(t, Math.PI * 1.5, ctx(50))).toBe(0)
  })

  it('image tiles close round the vase', () => {
    const t = tex({ type: 'image', amplitude: 2, image: img(4, 4, (x) => x * 80), imageFit: 'tile', imageScale: 95 })
    // 400 mm round / 95 mm → 4 tiles of 100 mm, so the pattern repeats every quarter turn.
    expect(textureOffset(t, 0.3, ctx(20))).toBeCloseTo(textureOffset(t, 0.3 + Math.PI / 2, ctx(20)), 6)
  })

  it('z gradient is full at the peak and fades away from it', () => {
    const t = tex({ type: 'waves', gradientStrength: 100, gradientPeak: 50 })
    expect(gradientWeight(t, 100, 200)).toBeCloseTo(1)
    expect(gradientWeight(t, 0, 200)).toBeCloseTo(0)
    expect(gradientWeight(t, 200, 200)).toBeCloseTo(0)
    expect(gradientWeight({ ...t, gradientStrength: 50 }, 0, 200)).toBeCloseTo(0.5)
    expect(gradientWeight({ ...t, gradientStrength: 0 }, 0, 200)).toBe(1)
    const top = tex({ type: 'waves', gradientStrength: 100, gradientPeak: 100 })
    expect(gradientWeight(top, 200, 200)).toBeCloseTo(1)
    expect(gradientWeight(top, 0, 200)).toBeCloseTo(0)
  })
})

describe('texture settings', () => {
  it('drops the old z-gradient type and bad pictures', () => {
    expect(sanitizeTexture({ type: 'zGradient' as never }).type).toBe('none')
    expect(sanitizeTexture({ image: { name: 'x', w: 4, h: 4, data: btoa('abc') } }).image).toBeNull()
    expect(sanitizeTexture({ image: img(4, 4, () => 0) }).image?.w).toBe(4)
  })

  it('fills new texture fields into old saved projects', () => {
    const p = normalizeProject({ design: { texture: { type: 'waves', amplitude: 2, count: 10, everyNLayers: 4, startOffset: 0 } } })
    expect(p.design.texture.bubbleWidth).toBe(10)
    expect(p.design.texture.gradientStrength).toBe(0)
    expect(p.design.texture.image).toBeNull()
  })

  it('every texture builds a toolpath', () => {
    for (const type of ['waves', 'verticalWaves', 'bubbles', 'alternative', 'image'] as const) {
      const p = defaultProject()
      p.design.texture = tex({ type, image: img(8, 8, (x, y) => ((x + y) % 2) * 255), gradientStrength: 40 })
      const tp = generateToolpath(p)
      expect(tp.count).toBeGreaterThan(1000)
      expect(Array.from(tp.pos).every(Number.isFinite)).toBe(true)
    }
  })
})
