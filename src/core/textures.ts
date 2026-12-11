import type { Attractor, TextureImage, TextureSettings, TextureType } from './types'

export interface TextureInfo {
  id: TextureType
  label: string
  description: string
}

export const TEXTURES: TextureInfo[] = [
  { id: 'none', label: 'None', description: 'Smooth surface.' },
  { id: 'waves', label: 'Waves', description: 'Vertical flutes: the wall waves in and out around the circumference.' },
  {
    id: 'verticalWaves',
    label: 'Vertical waves',
    description: 'Waves that flip every N layers, stacking into an alternating, woven pattern up the height.',
  },
  { id: 'bubbles', label: 'Bubbles', description: 'Rounded bumps on a staggered grid: each row is shifted half a bubble.' },
  {
    id: 'alternative',
    label: 'Alternative',
    description: 'Raised and sunken cells that swap every N layers, like a checkerboard wrapped round the vase.',
  },
  {
    id: 'image',
    label: 'Image',
    description: 'Displacement from a picture: black pushes the wall out by the full amplitude, white leaves it smooth.',
  },
]

/** Where on the vase a texture is evaluated. Lengths are design (fired) mm. */
export interface TextureContext {
  /** Height above the bed. */
  z: number
  /** Fractional layer index (printed height / layer height). */
  layer: number
  /** Height of the vase. */
  height: number
  /** Circumference used to size features in mm (bubbles, image tiles): that of the widest radius. */
  circumference: number
  /**
   * For attractors: the point's real angle (before twist) and its untextured radius, design mm.
   * Without `r` attractors are ignored.
   */
  worldTheta?: number
  r?: number
}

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

const frac = (x: number) => x - Math.floor(x)
const TAU = Math.PI * 2
/** Steepness of the Alternative cells' sides: higher is squarer (and needs more points per revolution). */
const CELL_SHARPNESS = 3

/** Bubbles around the vase: a whole number, so the pattern closes. */
export function bubblesAround(t: TextureSettings, circumference: number): number {
  return Math.max(1, Math.round(circumference / Math.max(t.bubbleWidth, 1e-3)))
}

/** Image tiles around the vase (tile fit): a whole number, so the pattern closes. */
export function tilesAround(t: TextureSettings, circumference: number): number {
  return Math.max(1, Math.round(circumference / Math.max(t.imageScale, 1e-3)))
}

let imageCache: { data: string; px: Uint8Array } | null = null
function imagePixels(im: TextureImage): Uint8Array {
  if (imageCache?.data === im.data) return imageCache.px
  const s = atob(im.data)
  const px = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) px[i] = s.charCodeAt(i)
  imageCache = { data: im.data, px }
  return px
}

/** Brightness 0 (black) … 1 (white) at image coordinates (x right, y up), each 0…1; bilinear. */
function sampleImage(im: TextureImage, x: number, y: number): number {
  const px = imagePixels(im)
  const fx = Math.min(Math.max(x, 0), 1) * (im.w - 1)
  const fy = (1 - Math.min(Math.max(y, 0), 1)) * (im.h - 1)
  const x0 = Math.min(Math.floor(fx), im.w - 2)
  const y0 = Math.min(Math.floor(fy), im.h - 2)
  const tx = fx - x0
  const ty = fy - y0
  const at = (i: number, j: number) => px[j * im.w + i]
  const a = at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx
  const b = at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx
  return (a * (1 - ty) + b * ty) / 255
}

/** Image texture strength 0…1 at angle theta. */
function imageValue(t: TextureSettings, theta: number, c: TextureContext): number {
  const im = t.image
  if (!im) return 0
  const u = frac(theta / TAU - t.imageX / 100) // around, 0…1 from the picture's left edge
  const v = c.z / Math.max(c.height, 1e-6) - t.imageY / 100 // up, from the picture's bottom edge
  let ix: number
  let iy: number
  if (t.imageFit === 'tile') {
    // Tiles `imageScale` mm wide (rounded so they close round the vase), keeping the picture's aspect ratio.
    const tileW = c.circumference / tilesAround(t, c.circumference)
    const tileH = (tileW * im.h) / im.w
    ix = (u * c.circumference) / tileW
    iy = (v * c.height) / tileH
  } else {
    // Wrap: at 100 % the picture goes once round and over the full height.
    const s = Math.max(t.imageScale, 1e-3) / 100
    ix = u / s
    iy = v / s
  }
  if (t.imageRepeatX) ix = frac(ix)
  else if (ix < 0 || ix > 1) return 0
  if (t.imageRepeatY) iy = frac(iy)
  else if (iy < 0 || iy > 1) return 0
  const g = sampleImage(im, ix, iy)
  return t.imageInvert ? g : 1 - g
}

/** Z gradient weight 0…1 at height z: 1 at the peak, falling off with distance from it by `gradientStrength`. */
export function gradientWeight(t: TextureSettings, z: number, height: number): number {
  if (t.gradientStrength <= 0) return 1
  const zn = Math.min(Math.max(z / Math.max(height, 1e-6), 0), 1)
  const p = t.gradientPeak / 100
  const d = Math.abs(zn - p) / Math.max(p, 1 - p, 1e-6)
  return Math.min(1, Math.max(0, 1 - (t.gradientStrength / 100) * d))
}

/** Distance (design mm) from the surface point (px, py, pz) to an attractor. */
export function attractorDistance(a: Attractor, px: number, py: number, pz: number): number {
  const ang = (a.angle * Math.PI) / 180
  const ux = Math.cos(ang)
  const uy = Math.sin(ang)
  // The attractor's first point in 3D: x along the view plane's horizontal, z up.
  const ax = a.x * ux
  const ay = a.x * uy
  if (a.kind === 'point') return Math.hypot(px - ax, py - ay, pz - a.z)
  // Plane: the line (x, z)→(x2, z2) in the view plane, extended perpendicular to the view.
  let dx = a.x2 - a.x
  let dz = a.z2 - a.z
  const len = Math.hypot(dx, dz)
  if (len < 1e-6) {
    dx = 1
    dz = 0
  } else {
    dx /= len
    dz /= len
  }
  // In-view normal of the line (−dz, dx), taken into 3D.
  const nx = -dz * ux
  const ny = -dz * uy
  const nz = dx
  return Math.abs(nx * (px - ax) + ny * (py - ay) + nz * (pz - a.z))
}

/** Influence 0…1 of one attractor at distance d: 1 on it, easing to 0 at its radius, times its strength. */
function attractorWeight(a: Attractor, d: number): number {
  const s = Math.min(Math.max(1 - d / Math.max(a.radius, 1e-6), 0), 1)
  return s * s * (3 - 2 * s) * (a.strength / 100)
}

/**
 * Texture strength 0…1 from the attractors at a surface point (world angle theta, height z, radius r; design mm).
 * Grow attractors raise it from `attractorOutside` towards 1 near them; fade attractors then lower it.
 */
export function attractorFactor(t: TextureSettings, theta: number, z: number, r: number): number {
  const list = t.attractors
  if (!list || list.length === 0) return 1
  const px = r * Math.cos(theta)
  const py = r * Math.sin(theta)
  let grow = -1
  let fade = 1
  for (const a of list) {
    const w = attractorWeight(a, attractorDistance(a, px, py, z))
    if (a.effect === 'grow') grow = Math.max(grow, w)
    else fade *= 1 - w
  }
  const base = grow < 0 ? 1 : t.attractorOutside / 100 + (1 - t.attractorOutside / 100) * grow
  return base * fade
}

/** Radial offset (mm) of the textured surface at angle `theta` (rad). */
export function textureOffset(t: TextureSettings, theta: number, c: TextureContext): number {
  if (t.type === 'none') return 0
  const count = Math.max(1, Math.round(t.count))
  let o: number
  switch (t.type) {
    case 'waves':
      o = t.amplitude * Math.sin(count * theta)
      break
    case 'verticalWaves':
      o = t.amplitude * Math.sin(count * theta) * flip(c.layer, t.everyNLayers, t.startOffset)
      break
    case 'alternative': {
      const sq = Math.tanh(CELL_SHARPNESS * Math.sin(count * theta)) / Math.tanh(CELL_SHARPNESS)
      o = t.amplitude * sq * flip(c.layer, t.everyNLayers, t.startOffset)
      break
    }
    case 'bubbles': {
      const n = bubblesAround(t, c.circumference)
      const v = c.z / Math.max(t.bubbleHeight, 1e-3)
      const row = Math.floor(v)
      const du = frac((theta / TAU) * n + (row % 2 === 1 ? 0.5 : 0)) - 0.5
      const dv = v - row - 0.5
      const d = 2 * Math.hypot(du, dv) // 0 at a bubble's centre, 1 where it meets the cell edge
      o = d < 1 ? t.amplitude * Math.cos((Math.PI / 2) * d) ** 2 : 0
      break
    }
    case 'image':
      o = t.amplitude * imageValue(t, theta, c)
      break
    default:
      return 0
  }
  const att = c.r === undefined ? 1 : attractorFactor(t, c.worldTheta ?? theta, c.z, c.r)
  return o * gradientWeight(t, c.z, c.height) * att
}

/** Largest radial offset the texture can produce, mm. */
export function textureMaxOffset(t: TextureSettings): number {
  if (t.type === 'none' || (t.type === 'image' && !t.image)) return 0
  return Math.abs(t.amplitude)
}

/**
 * Bumps around one lap of the wall, for sizing the resolution: waves or cells, or bubbles.
 * 0 when the texture has no fixed count (none, image).
 */
export function textureFeaturesAround(t: TextureSettings, circumference: number): number {
  switch (t.type) {
    case 'waves':
    case 'verticalWaves':
      return Math.max(1, Math.round(t.count))
    case 'alternative':
      // Squarer cells need about twice the points of a plain wave.
      return 2 * Math.max(1, Math.round(t.count))
    case 'bubbles':
      return bubblesAround(t, circumference)
    default:
      return 0
  }
}
