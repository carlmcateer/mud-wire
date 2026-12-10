import * as THREE from 'three'
import { APP_VERSION, gcodeFileName, downloadBlob } from '../core/gcode'
import { makeSurface, type Surface } from '../core/surface'
import type { Toolpath } from '../core/toolpath'
import type { Project } from '../core/types'
import { buildVaseGeometry } from '../ui/Vase3D'
import { summaryRows } from './summary'

const IMG = 900 // px per view

type ViewName = 'iso' | 'front' | 'top'

/** Render the fired-size vase from one direction to a PNG data URL (orthographic, white background). */
function renderView(renderer: THREE.WebGLRenderer, surface: Surface, project: Project, view: ViewName): string {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#ffffff')
  scene.add(new THREE.HemisphereLight('#ffffff', '#d6d3d1', 1.7))
  const sun = new THREE.DirectionalLight('#ffffff', 1.5)
  sun.position.set(300, 600, 400)
  scene.add(sun)
  const fill = new THREE.DirectionalLight('#ffffff', 0.5)
  fill.position.set(-400, 200, -300)
  scene.add(fill)

  const { wall, floor } = buildVaseGeometry(surface, project)
  const group = new THREE.Group()
  group.scale.setScalar(1 / surface.scale) // fired size
  group.add(new THREE.Mesh(wall, new THREE.MeshStandardMaterial({ color: '#c8825a', roughness: 0.82, side: THREE.DoubleSide })))
  if (floor) group.add(new THREE.Mesh(floor, new THREE.MeshStandardMaterial({ color: '#b97550', roughness: 0.9, side: THREE.DoubleSide })))
  scene.add(group)

  const H = surface.height / surface.scale
  const R = surface.maxR / surface.scale
  const half = Math.max(H, R * 2) * 0.62
  const cam = new THREE.OrthographicCamera(-half, half, half, -half, -5000, 5000)
  const cy = H / 2
  if (view === 'front') cam.position.set(0, cy, 1000)
  else if (view === 'top') {
    cam.position.set(0, 1000, 0)
    cam.up.set(0, 0, -1)
  } else cam.position.set(700, cy + 520, 700)
  cam.lookAt(0, view === 'top' ? 0 : cy, 0)
  if (view === 'top') {
    const r = R * 1.25
    Object.assign(cam, { left: -r, right: r, top: r, bottom: -r })
  }
  cam.updateProjectionMatrix()
  renderer.render(scene, cam)
  const url = renderer.domElement.toDataURL('image/jpeg', 0.88)
  wall.dispose()
  floor?.dispose()
  return url
}

/** Profile section drawn in 2D: fired silhouette with dimensions. */
function renderProfile(surface: Surface): string {
  const c = document.createElement('canvas')
  c.width = IMG
  c.height = IMG
  const g = c.getContext('2d')!
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, IMG, IMG)
  const Hd = surface.height / surface.scale // fired height, mm
  const samples = 200
  const pts: [number, number][] = []
  let maxR = 1
  for (let i = 0; i <= samples; i++) {
    const zd = (Hd * i) / samples
    const r = surface.silhouette(zd)
    pts.push([r, zd])
    maxR = Math.max(maxR, r)
  }
  const span = Math.max(Hd, maxR * 2) * 1.25
  const k = IMG / span
  const ox = IMG / 2
  const oy = IMG - (IMG - Hd * k) / 2
  const X = (r: number) => ox + r * k
  const Y = (z: number) => oy - z * k
  g.beginPath()
  pts.forEach(([r, z], i) => (i ? g.lineTo(X(r), Y(z)) : g.moveTo(X(r), Y(z))))
  for (let i = pts.length - 1; i >= 0; i--) g.lineTo(X(-pts[i][0]), Y(pts[i][1]))
  g.closePath()
  g.fillStyle = 'rgba(234, 88, 12, 0.12)'
  g.fill()
  g.strokeStyle = '#ea580c'
  g.lineWidth = 3
  g.stroke()
  // Axis and bed
  g.strokeStyle = '#a8a29e'
  g.lineWidth = 1.5
  g.setLineDash([10, 8])
  g.beginPath()
  g.moveTo(ox, Y(0) + 20)
  g.lineTo(ox, Y(Hd) - 20)
  g.stroke()
  g.setLineDash([])
  g.beginPath()
  g.moveTo(X(-maxR) - 30, Y(0))
  g.lineTo(X(maxR) + 30, Y(0))
  g.stroke()
  // Dimensions
  g.fillStyle = '#44403c'
  g.font = '28px Helvetica, Arial, sans-serif'
  g.textAlign = 'center'
  g.fillText(`Ø${(maxR * 2).toFixed(0)} mm`, ox, Y(Hd) - 34 > 30 ? Y(Hd) - 34 : 34)
  g.save()
  g.translate(X(maxR) + 60, (Y(0) + Y(Hd)) / 2)
  g.rotate(-Math.PI / 2)
  g.fillText(`${Hd.toFixed(0)} mm`, 0, 0)
  g.restore()
  return c.toDataURL('image/jpeg', 0.9)
}

/** jsPDF's built-in fonts are Latin-1: swap the few characters our text uses that are outside it. */
const latin1 = (t: string) => t.replace(/[—–]/g, '-').replace(/…/g, '...').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[^\x00-\xff]/g, '')

/** The PDF report as a file: its blob and printer-safe name. */
export async function makeReport(project: Project, tp: Toolpath, now = new Date()): Promise<{ blob: Blob; name: string }> {
  const { jsPDF } = await import('jspdf')
  const surface = makeSurface(project)

  const canvas = document.createElement('canvas')
  canvas.width = IMG
  canvas.height = IMG
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
  renderer.setSize(IMG, IMG, false)
  let images: { title: string; url: string }[]
  try {
    images = [
      { title: 'Isometric', url: renderView(renderer, surface, project, 'iso') },
      { title: 'Front', url: renderView(renderer, surface, project, 'front') },
      { title: 'Top', url: renderView(renderer, surface, project, 'top') },
      { title: 'Profile (fired size)', url: renderProfile(surface) },
    ]
  } finally {
    renderer.dispose()
    renderer.forceContextLoss()
  }

  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const W = 210
  const M = 14
  const name = project.design.name.trim() || 'Untitled vase'

  // Header
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(18)
  doc.setTextColor(28, 25, 23)
  doc.text(latin1(name), M, M + 6)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.setTextColor(120, 113, 108)
  doc.text(latin1(`Mud Wire ${APP_VERSION} print report · ${now.toLocaleString()}`), M, M + 12)

  // Nozzle callout
  doc.setFillColor(255, 237, 213)
  doc.roundedRect(W - M - 52, M, 52, 15, 2, 2, 'F')
  doc.setTextColor(194, 65, 12)
  doc.setFontSize(8)
  doc.text('NOZZLE NEEDED', W - M - 48, M + 5.5)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  doc.text(`${project.print.nozzle} mm`, W - M - 48, M + 12)

  // 2 × 2 views
  const top = M + 20
  const cell = (W - 2 * M - 6) / 2
  images.forEach((im, i) => {
    const x = M + (i % 2) * (cell + 6)
    const y = top + Math.floor(i / 2) * (cell + 9)
    doc.setDrawColor(231, 229, 228)
    doc.roundedRect(x, y, cell, cell, 2, 2, 'S')
    doc.addImage(im.url, 'JPEG', x + 1, y + 1, cell - 2, cell - 2)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(120, 113, 108)
    doc.text(im.title, x, y + cell + 4.5)
  })

  // Summary table
  let y = top + 2 * (cell + 9) + 4
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.setTextColor(28, 25, 23)
  doc.text('Print summary', M, y)
  y += 5
  doc.setFontSize(8.5)
  const rows = summaryRows(project, tp)
  const colW = (W - 2 * M) / 2
  rows.forEach(([k, v, strong], i) => {
    const col = i % 2
    const x = M + col * colW
    const yy = y + Math.floor(i / 2) * 5
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(120, 113, 108)
    doc.text(latin1(k), x, yy)
    doc.setFont('helvetica', strong ? 'bold' : 'normal')
    doc.setTextColor(strong ? 194 : 28, strong ? 65 : 25, strong ? 12 : 23)
    doc.text(latin1(v), x + 30, yy, { maxWidth: colW - 32 })
  })
  y += Math.ceil(rows.length / 2) * 5 + 3

  // Warnings
  if (tp.warnings.length) {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.setTextColor(28, 25, 23)
    doc.text('Check before printing', M, y)
    y += 4.5
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    for (const w of tp.warnings) {
      if (y > 288) break
      doc.setTextColor(w.level === 'error' ? 185 : 161, w.level === 'error' ? 28 : 98, w.level === 'error' ? 28 : 7)
      const lines = doc.splitTextToSize(latin1(`${w.level === 'error' ? '!' : '-'} ${w.text}`), W - 2 * M)
      doc.text(lines, M, y)
      y += 4 * lines.length
    }
  }

  return { blob: doc.output('blob'), name: gcodeFileName(name, now).replace(/\.gcode$/, '_report.pdf') }
}

export async function saveReport(project: Project, tp: Toolpath, now = new Date()): Promise<void> {
  const { blob, name } = await makeReport(project, tp, now)
  downloadBlob(blob, name)
}
