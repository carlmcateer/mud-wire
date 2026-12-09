import type { TextureSettings, TextureType } from './types'

export interface TextureInfo {
  id: TextureType
  label: string
  description: string
  comingSoon?: boolean
}

export const TEXTURES: TextureInfo[] = [
  { id: 'none', label: 'None', description: 'Smooth surface.' },
  { id: 'waves', label: 'Waves', description: 'Vertical flutes: the wall waves in and out around the circumference.' },
  {
    id: 'verticalWaves',
    label: 'Vertical waves',
    description: 'Waves that flip every N layers, stacking into an alternating, woven pattern up the height.',
  },
  { id: 'bubbles', label: 'Bubbles', description: 'Rounded bumps.', comingSoon: true },
  { id: 'alternative', label: 'Alternative', description: 'Cell pattern.', comingSoon: true },
  { id: 'image', label: 'Image', description: 'Displacement from a picture.', comingSoon: true },
  { id: 'zGradient', label: 'Z gradient', description: 'Fade texture with height.', comingSoon: true },
]

/**
 * Smoothed square wave in [-1, 1] with half-period `n` layers.
 * Transitions take about one layer so the spiral never jumps sideways.
 */
function flip(layer: number, n: number, offset: number): number {
  const u = (layer - offset) / Math.max(n, 1e-3)
  const s = Math.sin(Math.PI * u)
  const edge = Math.sin(Math.PI * Math.min(0.5, 0.5 / Math.max(n, 1e-3)))
  return Math.max(-1, Math.min(1, s / edge))
}

/**
 * Radial offset (mm) of the textured surface at angle `theta` (rad) and fractional layer index `layer`.
 */
export function textureOffset(t: TextureSettings, theta: number, layer: number): number {
  const count = Math.max(1, Math.round(t.count))
  switch (t.type) {
    case 'waves':
      return t.amplitude * Math.sin(count * theta)
    case 'verticalWaves':
      return t.amplitude * Math.sin(count * theta) * flip(layer, t.everyNLayers, t.startOffset)
    default:
      return 0
  }
}

/** Largest radial offset the texture can produce, mm. */
export function textureMaxOffset(t: TextureSettings): number {
  return t.type === 'waves' || t.type === 'verticalWaves' ? Math.abs(t.amplitude) : 0
}
