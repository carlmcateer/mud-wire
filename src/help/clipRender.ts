import * as THREE from 'three'
import { buildBead } from '../core/bead'
import { buildProfile } from '../core/profile'
import { makeSurface } from '../core/surface'
import { MoveKind, generateToolpath } from '../core/toolpath'
import type { Project } from '../core/types'
import type { HelpId } from './topics'
import { createShowcaseScene } from '../ui/showcaseScene'

/**
 * Dev-only: renders the short looping help clips (public/help/clips/<id>.mp4 + .jpg) from the real geometry code,
 * frame by frame, like the showcase video. Used by clips.html; never part of the app bundle.
 */

export const CLIP_W = 480
export const CLIP_H = 320
/** Size of the clip being rendered (a sequence can be larger than a help clip). */
let W = CLIP_W
let Hc = CLIP_H
/** Height of the picture above the step chips (all of it when there are none). */
let Hv = CLIP_H
const FPS = 24
const BG = '#0b0b0d'

/** 'split': the Profile view on the left and the same design in 3D on the right, changing together. */
export type ClipView = 'form' | 'revolve' | 'toolpath' | 'draw' | 'preview' | 'profile' | 'split'

export interface CameraSpec {
  /** Azimuth at the start, degrees (0 looks at the vase's +X side, where attractors at 0° sit). */
  az?: number
  /** Degrees turned over the whole clip. */
  spin?: number
  /** Elevation, degrees. */
  el?: number
  /** Point looked at, as a fraction of the height. */
  y?: number
  /** Size of the region kept in frame, mm (default: the whole vase). */
  size?: number
}

export interface ClipSpec {
  id: HelpId
  view: ClipView
  seconds?: number
  /** A smooth sweep: the design at u ∈ [0, 1]; u goes 0 → 1 → 0 over the clip so it loops. */
  at?: (u: number) => Project
  /** Or discrete states, held in turn. */
  steps?: Project[]
  /** A fixed design (turntable). */
  project?: Project
  caption: (p: Project, u: number) => string
  camera?: CameraSpec
  /** Preview views: scale the bead width by the flow, to show flow changing the wall. */
  beadByFlow?: boolean
  /** Toolpath views: only show moves up to this height, mm (to see the base on its own). */
  maxZ?: number
  /** Profile view: the index of the control point to highlight. */
  highlight?: number
  /** Draw a printer's build volume (a wire cylinder), green while the vase fits and red when it doesn't. */
  volume?: { diameter: number; height: number }
}

const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))

// --- Scene builders: one three.js group per design state -------------------------------------------------------

interface Built {
  group: THREE.Group
  H: number
  R: number
  /** For 'revolve' and 'draw': show this fraction (0–1). */
  progress?: (f: number) => void
  dispose: () => void
}

const clay = () => new THREE.MeshStandardMaterial({ color: '#c8825a', roughness: 0.8, side: THREE.DoubleSide })

function buildForm(p: Project, columnMajor = false): Built {
  const s = makeSurface(p)
  const H = s.height
  const cols = 180
  const rows = Math.min(260, Math.max(80, Math.ceil((H / p.print.layerHeight) * 2)))
  const pos = new Float32Array((rows + 1) * (cols + 1) * 3)
  for (let j = 0; j <= rows; j++) {
    const z = (H * j) / rows
    for (let i = 0; i <= cols; i++) {
      const th = ((i % cols) / cols) * Math.PI * 2
      const r = s.radius(th, z)
      const k = (j * (cols + 1) + i) * 3
      pos[k] = r * Math.cos(th)
      pos[k + 1] = z
      pos[k + 2] = -r * Math.sin(th)
    }
  }
  const idx: number[] = []
  const quad = (i: number, j: number) => {
    const a = j * (cols + 1) + i
    const b = a + cols + 1
    idx.push(a, a + 1, b, b, a + 1, b + 1)
  }
  // Column-major order lets a draw range sweep the surface round the axis (the 'revolve' clip).
  if (columnMajor) for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) quad(i, j)
  else for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) quad(i, j)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  const mat = clay()
  const group = new THREE.Group()
  group.add(new THREE.Mesh(geo, mat))
  // Floor disc.
  const floor = new THREE.Mesh(new THREE.CircleGeometry(s.radius(0, 0) * 0.98, 96).rotateX(-Math.PI / 2), mat)
  floor.position.y = 0.3
  if (!columnMajor) group.add(floor)
  let progress: Built['progress']
  if (columnMajor) {
    // The profile line at the sweep's leading edge.
    const line = new THREE.BufferGeometry()
    const lp = new Float32Array((rows + 1) * 3)
    line.setAttribute('position', new THREE.BufferAttribute(lp, 3))
    const edge = new THREE.Line(line, new THREE.LineBasicMaterial({ color: '#f97316' }))
    group.add(edge)
    progress = (f) => {
      const c = Math.max(1, Math.round(f * cols))
      geo.setDrawRange(0, c * rows * 6)
      for (let j = 0; j <= rows; j++) {
        const k = (j * (cols + 1) + c) * 3
        lp[j * 3] = pos[k] * 1.004
        lp[j * 3 + 1] = pos[k + 1]
        lp[j * 3 + 2] = pos[k + 2] * 1.004
      }
      line.attributes.position.needsUpdate = true
    }
  }
  return {
    group,
    H,
    R: s.maxR,
    progress,
    dispose: () => {
      geo.dispose()
      floor.geometry.dispose()
      mat.dispose()
    },
  }
}

function buildToolpath(p: Project, maxZ = Infinity): Built {
  const s = makeSurface(p)
  const tp = generateToolpath(p, s)
  const H = s.height
  const pts: number[] = []
  const cols: number[] = []
  const lo = new THREE.Color('#9a3412')
  const hi = new THREE.Color('#fdba74')
  const baseCol = new THREE.Color('#60a5fa')
  const c = new THREE.Color()
  for (let i = 1; i < tp.count; i++) {
    if (tp.kind[i] === MoveKind.Travel || tp.pos[i * 3 + 2] > maxZ) continue
    for (const j of [i - 1, i]) {
      pts.push(tp.pos[j * 3] - p.print.originX, tp.pos[j * 3 + 2], -(tp.pos[j * 3 + 1] - p.print.originY))
      if (tp.kind[i] === MoveKind.Base) c.copy(baseCol)
      else c.copy(lo).lerp(hi, tp.pos[j * 3 + 2] / Math.max(H, 1))
      cols.push(c.r, c.g, c.b)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3))
  const mat = new THREE.LineBasicMaterial({ vertexColors: true })
  const group = new THREE.Group()
  group.add(new THREE.LineSegments(geo, mat))
  const n = pts.length / 3
  let R = s.maxR
  for (let i = 0; i < n; i++) R = Math.max(R, Math.hypot(pts[i * 3], pts[i * 3 + 2]))
  return {
    group,
    H,
    R,
    progress: (f) => geo.setDrawRange(0, Math.max(2, Math.floor((f * n) / 2) * 2)),
    dispose: () => {
      geo.dispose()
      mat.dispose()
    },
  }
}

function buildPreview(p: Project, byFlow: boolean): Built {
  const s = makeSurface(p)
  const tp = generateToolpath(p, s)
  const w = byFlow ? p.print.nozzle * p.print.flow : p.print.nozzle
  const bead = buildBead(tp, w, p.print.baseSpacing, p.print.layerHeight)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(bead.position, 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(bead.normal, 3))
  geo.setIndex(new THREE.BufferAttribute(bead.index, 1))
  const mat = new THREE.MeshStandardMaterial({ color: '#c47a4a', roughness: 0.85 })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.position.set(-p.print.originX, 0, p.print.originY)
  const group = new THREE.Group()
  group.add(mesh)
  return {
    group,
    H: s.height,
    R: s.maxR,
    dispose: () => {
      geo.dispose()
      mat.dispose()
    },
  }
}

function build(view: ClipView, p: Project, spec: ClipSpec): Built {
  if (view === 'revolve') return buildForm(p, true)
  if (view === 'toolpath' || view === 'draw') return buildToolpath(p, spec.maxZ)
  if (view === 'preview') return buildPreview(p, !!spec.beadByFlow)
  return buildForm(p)
}

// --- Profile view, drawn in 2D -------------------------------------------------------------------------------

/** The Profile view, drawn across the canvas or into its left `w` pixels. */
function drawProfile(ctx: CanvasRenderingContext2D, p: Project, frame: { H: number; R: number }, highlight?: number, w = W) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, w, Hv)
  ctx.clip()
  ctx.fillStyle = BG
  ctx.fillRect(0, 0, w, Hv)
  const scale = 1 / (1 - p.design.shrinkage / 100)
  const lut = buildProfile(p.design.points, 300)
  const pad = 30
  const k = Math.min((Hv - 2 * pad) / (frame.H * 1.02), (w - 2 * pad) / (frame.R * 2 * 1.05))
  const cx = w / 2
  const by = Hv - pad + 6
  const X = (r: number) => cx + r * k
  const Y = (z: number) => by - z * k
  // Grid.
  ctx.strokeStyle = 'rgba(255,255,255,0.05)'
  ctx.lineWidth = 1
  for (let g = 0; g <= frame.H * 1.1; g += 50) {
    ctx.beginPath()
    ctx.moveTo(0, Y(g))
    ctx.lineTo(w, Y(g))
    ctx.stroke()
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.12)'
  ctx.beginPath()
  ctx.moveTo(0, by)
  ctx.lineTo(w, by)
  ctx.moveTo(cx, 0)
  ctx.lineTo(cx, by)
  ctx.stroke()
  const curve = lut.curve
  // Printed size ghost (dashed), both sides.
  ctx.setLineDash([4, 4])
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'
  for (const side of [1, -1]) {
    ctx.beginPath()
    curve.forEach(([r, z], i) => (i ? ctx.lineTo(X(side * r * scale), Y(z * scale)) : ctx.moveTo(X(side * r * scale), Y(z * scale))))
    ctx.stroke()
  }
  ctx.setLineDash([])
  // Fired form, filled.
  ctx.beginPath()
  curve.forEach(([r, z], i) => (i ? ctx.lineTo(X(r), Y(z)) : ctx.moveTo(X(r), Y(z))))
  for (let i = curve.length - 1; i >= 0; i--) ctx.lineTo(X(-curve[i][0]), Y(curve[i][1]))
  ctx.closePath()
  ctx.fillStyle = 'rgba(194,65,12,0.28)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.45)'
  ctx.lineWidth = 1.2
  ctx.stroke()
  // The editable side in orange, with its control polygon and points.
  ctx.strokeStyle = '#f97316'
  ctx.lineWidth = 2.2
  ctx.beginPath()
  curve.forEach(([r, z], i) => (i ? ctx.lineTo(X(r), Y(z)) : ctx.moveTo(X(r), Y(z))))
  ctx.stroke()
  const pts = p.design.points
  ctx.setLineDash([2, 3])
  ctx.strokeStyle = 'rgba(249,115,22,0.6)'
  ctx.lineWidth = 1
  ctx.beginPath()
  pts.forEach((q, i) => (i ? ctx.lineTo(X(q.r), Y(q.z)) : ctx.moveTo(X(q.r), Y(q.z))))
  ctx.stroke()
  ctx.setLineDash([])
  pts.forEach((q, i) => {
    ctx.beginPath()
    ctx.arc(X(q.r), Y(q.z), i === highlight ? 6 : 4.5, 0, Math.PI * 2)
    ctx.fillStyle = i === highlight ? '#f97316' : BG
    ctx.fill()
    ctx.strokeStyle = '#f97316'
    ctx.lineWidth = 2
    ctx.stroke()
  })
  ctx.restore()
}

function drawCaption(ctx: CanvasRenderingContext2D, text: string) {
  if (!text) return
  const k = W / CLIP_W
  ctx.font = `600 ${Math.round(15 * k)}px system-ui, -apple-system, "Segoe UI", sans-serif`
  const w = ctx.measureText(text).width
  ctx.fillStyle = 'rgba(0,0,0,0.55)'
  ctx.beginPath()
  ctx.roundRect(12 * k, 12 * k, w + 20 * k, 28 * k, 8 * k)
  ctx.fill()
  ctx.fillStyle = '#f5f5f4'
  ctx.fillText(text, 22 * k, 31 * k)
}

/** Step chips along the bottom edge, the current one in orange. */
function drawChips(ctx: CanvasRenderingContext2D, chips: string[], current: number) {
  const k = W / CLIP_W
  ctx.font = `600 ${Math.round(11 * k)}px system-ui, -apple-system, "Segoe UI", sans-serif`
  const pad = 9 * k
  const gap = 6 * k
  const h = 20 * k
  const labels = chips.map((c, i) => `${i + 1} ${c}`)
  const widths = labels.map((l) => ctx.measureText(l).width + pad * 2)
  let x = (W - widths.reduce((a, b) => a + b, 0) - gap * (chips.length - 1)) / 2
  const y = Hc - h - 10 * k
  labels.forEach((l, i) => {
    ctx.fillStyle = i === current ? '#ea580c' : 'rgba(0,0,0,0.55)'
    ctx.beginPath()
    ctx.roundRect(x, y, widths[i], h, h / 2)
    ctx.fill()
    ctx.fillStyle = i === current ? '#fff' : i < current ? 'rgba(245,245,244,0.75)' : 'rgba(245,245,244,0.45)'
    ctx.fillText(l, x + pad, y + h * 0.68)
    x += widths[i] + gap
  })
}

/** A printer's build volume as a wire cylinder on the bed. */
function buildVolume(diameter: number, height: number) {
  const r = diameter / 2
  const pts: number[] = []
  const n = 96
  for (const y of [0, height])
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2
      const a1 = ((i + 1) / n) * Math.PI * 2
      pts.push(r * Math.cos(a0), y, r * Math.sin(a0), r * Math.cos(a1), y, r * Math.sin(a1))
    }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    pts.push(r * Math.cos(a), 0, r * Math.sin(a), r * Math.cos(a), height, r * Math.sin(a))
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
  const mat = new THREE.LineBasicMaterial({ color: '#4ade80', transparent: true, opacity: 0.7 })
  const group = new THREE.Group()
  group.add(new THREE.LineSegments(geo, mat))
  return {
    group,
    setFits: (fits: boolean) => mat.color.set(fits ? '#4ade80' : '#f87171'),
    dispose: () => (geo.dispose(), mat.dispose()),
  }
}

// --- Rendering ---------------------------------------------------------------------------------------------------

export interface RenderedClip {
  mp4: Blob
  jpg: Blob
}

/** The design shown at time t, the sweep position u, and the state index (for steps). */
function stateAt(spec: ClipSpec, t: number, T: number): { p: Project; u: number; key: string } {
  if (spec.at) {
    const u = smooth(0.5 - 0.5 * Math.cos((2 * Math.PI * t) / T))
    const uq = Math.round(u * 96) / 96
    return { p: spec.at(uq), u: uq, key: `u${uq}` }
  }
  if (spec.steps) {
    const i = Math.min(spec.steps.length - 1, Math.floor((t / T) * spec.steps.length))
    return { p: spec.steps[i], u: i, key: `s${i}` }
  }
  return { p: spec.project!, u: 0, key: 'p' }
}

export async function renderClip(spec: ClipSpec): Promise<RenderedClip> {
  return renderSequence([spec])
}

export interface SequenceOptions {
  width?: number
  height?: number
  bitrate?: number
  /** Labels drawn as chips along the bottom, one per segment, the current one lit. */
  chips?: string[]
  /** Poster frame: [segment index, fraction through it]. */
  poster?: [number, number]
}

/** One or more clip specs played back to back into a single video (the welcome overview is five). */
export async function renderSequence(specs: ClipSpec[], opts: SequenceOptions = {}): Promise<RenderedClip> {
  const mb = await import('mediabunny')
  W = opts.width ?? CLIP_W
  Hc = opts.height ?? CLIP_H
  Hv = opts.chips ? Hc - Math.round((40 * W) / CLIP_W / 2) * 2 : Hc

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = Hc
  const ctx = canvas.getContext('2d')!

  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
  renderer.setPixelRatio(2)
  renderer.setSize(W, Hv, false)
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(BG)
  scene.add(new THREE.HemisphereLight('#ffffff', '#1d1d22', 1.4))
  const key = new THREE.DirectionalLight('#ffffff', 1.6)
  key.position.set(300, 600, 400)
  const fill = new THREE.DirectionalLight('#ffffff', 0.5)
  fill.position.set(-400, 200, -300)
  scene.add(key, fill)
  const camera = new THREE.PerspectiveCamera(30, W / Hv, 1, 50000)

  const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new mb.BufferTarget() })
  const source = new mb.CanvasSource(canvas, { codec: 'avc', bitrate: opts.bitrate ?? 650_000, keyFrameInterval: 2 })
  output.addVideoTrack(source, { frameRate: FPS })
  let poster: Blob | null = null
  const posterAt = opts.poster ?? [0, specs[0].view === 'draw' ? 0.9 : 0.5]
  const cache = new Map<string, Built>()
  let shown: Built | null = null
  const volume = new THREE.Group()
  scene.add(volume)
  let t0 = 0
  try {
    await output.start()
    for (let si = 0; si < specs.length; si++) {
      const spec = specs[si]
      const T = spec.seconds ?? 4
      const frames = Math.round(T * FPS)

      // Frame every state the same way, so a growing vase visibly grows: fit the largest.
      const states = spec.steps ?? (spec.at ? [spec.at(0), spec.at(1)] : [spec.project!])
      const frame = { H: 1, R: 1 }
      for (const p of states) {
        const s = makeSurface(p)
        frame.H = Math.max(frame.H, s.height)
        frame.R = Math.max(frame.R, s.maxR + (p.print.baseMode === 'oversized' && p.print.baseLayers > 0 ? p.print.baseMargin : 0))
      }
      if (spec.volume) {
        frame.H = Math.max(frame.H, spec.volume.height)
        frame.R = Math.max(frame.R, spec.volume.diameter / 2)
      }
      // Profile clips are drawn at fired (design) size.
      const profileFrame = { H: 1, R: 1 }
      for (const p of states) {
        const lut = buildProfile(p.design.points, 200)
        const sc = 1 / (1 - p.design.shrinkage / 100)
        profileFrame.H = Math.max(profileFrame.H, lut.height * sc)
        profileFrame.R = Math.max(profileFrame.R, lut.maxR * sc)
      }
      const cam = spec.camera ?? {}
      // A split clip renders the 3D into the right half.
      const split = spec.view === 'split'
      const vw = split ? W / 2 : W
      renderer.setSize(vw, Hv, false)
      camera.aspect = vw / Hv
      const vol = spec.volume ? buildVolume(spec.volume.diameter, spec.volume.height) : null
      if (vol) volume.add(vol.group)

      for (let f = 0; f < frames; f++) {
        const t = f / FPS
        const { p, u, key: k } = stateAt(spec, t, T)
        if (spec.view === 'profile') {
          drawProfile(ctx, p, profileFrame, spec.highlight)
        } else {
          // Sweeps rebuild each new state; steps keep theirs for the whole clip.
          const ck = `${si}:${k}`
          let b = cache.get(ck)
          if (!b) {
            b = build(spec.view, p, spec)
            if (spec.at) {
              for (const [kk, old] of cache) if (kk !== ck) (old.dispose(), cache.delete(kk))
            }
            cache.set(ck, b)
          }
          if (shown !== b) {
            if (shown) scene.remove(shown.group)
            scene.add(b.group)
            shown = b
          }
          if (vol && spec.volume) {
            const s = makeSurface(p)
            vol.setFits(s.height <= spec.volume.height && s.maxR * 2 <= spec.volume.diameter)
          }
          if (b.progress) b.progress(spec.view === 'draw' ? smooth(t / (T * 0.85)) : spec.view === 'revolve' ? smooth(t / (T * 0.75)) : 1)
          // Camera: fit the frame region, orbit slowly.
          const size = cam.size ?? Math.max(frame.H * 1.05, (frame.R * 2.1) / camera.aspect)
          const dist = (size / 2 / Math.tan((camera.fov * Math.PI) / 360)) * (cam.size ? 1.12 : 1.28)
          const az = (((cam.az ?? 35) + (cam.spin ?? 40) * (t / T)) * Math.PI) / 180
          const el = ((cam.el ?? 14) * Math.PI) / 180
          const ty = (cam.y ?? 0.48) * frame.H
          camera.position.set(Math.cos(az) * Math.cos(el) * dist, ty + Math.sin(el) * dist, -Math.sin(az) * Math.cos(el) * dist)
          camera.lookAt(0, ty, 0)
          camera.near = dist / 50
          camera.far = dist * 10
          camera.updateProjectionMatrix()
          renderer.render(scene, camera)
          ctx.drawImage(renderer.domElement, W - vw, 0, vw, Hv)
          if (split) {
            drawProfile(ctx, p, profileFrame, spec.highlight, W / 2)
            ctx.fillStyle = 'rgba(255,255,255,0.12)'
            ctx.fillRect(W / 2, 0, 1, Hv)
          }
        }
        drawCaption(ctx, spec.caption(p, u))
        if (opts.chips) {
          ctx.fillStyle = BG
          ctx.fillRect(0, Hv, W, Hc - Hv)
          drawChips(ctx, opts.chips, si)
        }
        // Sequences fade in from black at each cut.
        if (specs.length > 1 && t < 0.3) {
          ctx.fillStyle = `rgba(11,11,13,${1 - t / 0.3})`
          ctx.fillRect(0, 0, W, Hv)
        }
        await source.add(t0 + t, 1 / FPS)
        if (si === posterAt[0] && f === Math.floor(frames * posterAt[1])) poster = await new Promise<Blob>((r) => canvas.toBlob((b) => r(b!), 'image/jpeg', 0.82))
      }
      t0 += frames / FPS
      // Free this segment's scenes before the next.
      if (shown) scene.remove(shown.group)
      shown = null
      for (const b of cache.values()) b.dispose()
      cache.clear()
      if (vol) (volume.remove(vol.group), vol.dispose())
    }
    await output.finalize()
    const buf = (output.target as InstanceType<typeof mb.BufferTarget>).buffer!
    return { mp4: new Blob([buf], { type: 'video/mp4' }), jpg: poster! }
  } catch (e) {
    if (output.state !== 'finalized') await output.cancel().catch(() => {})
    throw e
  } finally {
    for (const b of cache.values()) b.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
    W = CLIP_W
    Hc = CLIP_H
    Hv = CLIP_H
  }
}

/** The showcase itself, fast-forwarded into a short clip. */
export async function renderShowcaseClip(p: Project, seconds = 8): Promise<RenderedClip> {
  const mb = await import('mediabunny')
  const frames = Math.round(seconds * FPS)
  const canvas = document.createElement('canvas')
  canvas.width = CLIP_W
  canvas.height = CLIP_H
  const ctx = canvas.getContext('2d')!
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
  renderer.setPixelRatio(2)
  renderer.setSize(CLIP_W, CLIP_H, false)
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(BG)
  const surface = makeSurface(p)
  const sc = createShowcaseScene({ project: p, surface, tp: generateToolpath(p, surface), dark: true })
  scene.add(sc.root)
  const camera = new THREE.PerspectiveCamera(32, CLIP_W / CLIP_H, 1, 50000)
  const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new mb.BufferTarget() })
  const source = new mb.CanvasSource(canvas, { codec: 'avc', bitrate: 750_000, keyFrameInterval: 2 })
  output.addVideoTrack(source, { frameRate: FPS })
  let poster: Blob | null = null
  try {
    await output.start()
    for (let f = 0; f < frames; f++) {
      const t = f / FPS
      const stage = sc.stages[sc.update(sc.fade / 2 + (t / seconds) * sc.duration, camera)]
      renderer.render(scene, camera)
      ctx.drawImage(renderer.domElement, 0, 0, CLIP_W, CLIP_H)
      drawCaption(ctx, stage)
      await source.add(t, 1 / FPS)
      if (f === Math.floor(frames * 0.4)) poster = await new Promise<Blob>((r) => canvas.toBlob((b) => r(b!), 'image/jpeg', 0.82))
    }
    await output.finalize()
    const buf = (output.target as InstanceType<typeof mb.BufferTarget>).buffer!
    return { mp4: new Blob([buf], { type: 'video/mp4' }), jpg: poster! }
  } finally {
    sc.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  }
}
