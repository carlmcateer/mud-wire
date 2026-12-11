import * as THREE from 'three'
import { gcodeFileName } from '../core/gcode'
import type { Surface } from '../core/surface'
import type { Toolpath } from '../core/toolpath'
import type { Project } from '../core/types'
import { createShowcaseScene } from '../ui/showcaseScene'

/** 9:16 for Reels, TikTok, Shorts and Stories. */
export const VIDEO_W = 1080
export const VIDEO_H = 1920
const FPS = 30
const BG = '#0b0b0d'
export const REPO_URL = 'github.com/carlmcateer/mud-wire'
export const APP_URL = 'https://carlmcateer.github.io/mud-wire/'
export const BYLINE = 'Made with Mud Wire by batchsizezero.com'

/** The batchsizezero logo, its navy recoloured to near-white so it reads on the dark video. */
async function loadLogo(): Promise<HTMLImageElement | null> {
  try {
    const svg = await (await fetch(`${import.meta.env.BASE_URL}brand/bsz-logo.svg`)).text()
    const light = svg.replace(/#023047/gi, '#f5f5f4')
    const url = URL.createObjectURL(new Blob([light], { type: 'image/svg+xml' }))
    const img = new Image()
    img.src = url
    await img.decode()
    return img
  } catch {
    return null
  }
}

function drawWatermark(ctx: CanvasRenderingContext2D, name: string, stage: string, logo: HTMLImageElement | null) {
  const W = VIDEO_W
  const H = VIDEO_H
  const font = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
  // Soft fade behind the bottom band so the text reads over the vase.
  const g = ctx.createLinearGradient(0, H - 420, 0, H)
  g.addColorStop(0, 'rgba(11,11,13,0)')
  g.addColorStop(1, 'rgba(11,11,13,0.85)')
  ctx.fillStyle = g
  ctx.fillRect(0, H - 420, W, 420)

  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = 'rgba(245,245,244,0.6)'
  ctx.font = `500 30px ${font}`
  ctx.fillText(stage, 72, 120)

  // The design's name, then a small credit for the tool (not the design) and the repo link.
  const size = 76
  const x0 = 64
  const yBase = H - 120
  if (logo) ctx.drawImage(logo, x0, yBase - size + 16, size, size)
  const tx = logo ? x0 + size + 26 : x0
  ctx.fillStyle = '#f5f5f4'
  ctx.font = `600 34px ${font}`
  ctx.fillText(name, tx, yBase - 34, W - tx - 60)
  ctx.fillStyle = '#fb8500'
  ctx.font = `500 24px ${font}`
  ctx.fillText(BYLINE, tx, yBase - 2)
  ctx.fillStyle = 'rgba(245,245,244,0.6)'
  ctx.font = `400 21px ${font}`
  ctx.fillText(REPO_URL, tx, yBase + 28)
}

export class VideoUnsupportedError extends Error {}

/**
 * Render one loop of the showcase as a 1080 × 1920 MP4 (H.264), watermarked, frame by frame, so it is smooth on any
 * machine. Progress goes 0 → 1; abort the signal to stop.
 */
export async function renderShowcaseVideo(
  project: Project,
  surface: Surface,
  tp: Toolpath,
  onProgress: (f: number) => void,
  signal: AbortSignal,
  now = new Date(),
): Promise<File> {
  const mb = await import('mediabunny')
  if (typeof VideoEncoder === 'undefined' || !(await mb.canEncodeVideo('avc', { width: VIDEO_W, height: VIDEO_H })))
    throw new VideoUnsupportedError('This browser cannot encode MP4 video. Try Chrome, Edge or Safari.')

  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
  renderer.setPixelRatio(1)
  renderer.setSize(VIDEO_W, VIDEO_H, false)
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(BG)
  const sc = createShowcaseScene({ project, surface, tp, dark: true })
  scene.add(sc.root)
  const camera = new THREE.PerspectiveCamera(32, VIDEO_W / VIDEO_H, 1, 20000)

  const canvas = document.createElement('canvas')
  canvas.width = VIDEO_W
  canvas.height = VIDEO_H
  const ctx = canvas.getContext('2d')!
  const logo = await loadLogo()
  const name = project.design.name || 'Untitled vase'

  const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new mb.BufferTarget() })
  const source = new mb.CanvasSource(canvas, { codec: 'avc', bitrate: 8_000_000, keyFrameInterval: 2 })
  output.addVideoTrack(source, { frameRate: FPS })
  try {
    await output.start()
    const frames = Math.round(sc.duration * FPS)
    for (let i = 0; i < frames; i++) {
      if (signal.aborted) throw new DOMException('Cancelled', 'AbortError')
      const t = sc.fade / 2 + i / FPS
      const stage = sc.stages[sc.update(t, camera)]
      renderer.render(scene, camera)
      ctx.drawImage(renderer.domElement, 0, 0)
      drawWatermark(ctx, name, stage, logo)
      await source.add(i / FPS, 1 / FPS)
      if (i % 6 === 0) {
        onProgress(i / frames)
        await new Promise((r) => setTimeout(r, 0)) // let the progress bar paint
      }
    }
    await output.finalize()
    onProgress(1)
    const buf = (output.target as InstanceType<typeof mb.BufferTarget>).buffer!
    return new File([buf], gcodeFileName(name, now).replace(/\.gcode$/, '_showcase.mp4'), { type: 'video/mp4' })
  } catch (e) {
    if (output.state !== 'finalized') await output.cancel().catch(() => {})
    throw e
  } finally {
    sc.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
    if (logo) URL.revokeObjectURL(logo.src)
  }
}
