import * as THREE from 'three'
import { buildBead } from '../core/bead'
import { buildMorph, morphPositions } from '../core/morph'
import type { Surface } from '../core/surface'
import { MoveKind, type Toolpath } from '../core/toolpath'
import type { Project } from '../core/types'

/**
 * The showcase as a plain three.js scene driven only by time t (seconds), so the live view and the exported video
 * show exactly the same thing: profile cage → form (texture grows, then the twist turns in) → toolpath drawing
 * itself on → printed clay preview, cross-fading and looping.
 */
export interface ShowcaseScene {
  root: THREE.Group
  /** Length of one loop, seconds. */
  duration: number
  /** Crossfade length, seconds; start a video at fade / 2 so it opens on a clean first stage and loops seamlessly. */
  fade: number
  stages: readonly string[]
  /** Pose the scene and camera for time t. Returns the stage most visible. */
  update(t: number, camera: THREE.PerspectiveCamera, opts?: { reduced?: boolean }): number
  dispose(): void
}

const FADE = 1.2
const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))

export function createShowcaseScene({ project, surface, tp, dark }: { project: Project; surface: Surface; tp: Toolpath; dark: boolean }): ShowcaseScene {
  const H = surface.height
  const R = surface.maxR
  const { print } = project

  // --- Form morph ---------------------------------------------------------------------------------------------
  const cols = Math.min(Math.max(print.pointsPerRev, 96), 300)
  const rows = Math.min(Math.max(Math.ceil((H / print.layerHeight) * 2), 60), 240)
  const morph = buildMorph(surface, cols, rows)
  const formPos = new Float32Array((rows + 1) * (cols + 1) * 3)
  morphPositions(morph, 0, 0, formPos)
  const idx: number[] = []
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i
      const b = a + cols + 1
      idx.push(a, a + 1, b, b, a + 1, b + 1)
    }
  const formGeo = new THREE.BufferGeometry()
  formGeo.setAttribute('position', new THREE.BufferAttribute(formPos, 3))
  formGeo.setIndex(idx)
  formGeo.computeVertexNormals()
  // Floor: a fan from the axis to the bottom row.
  const floorPos = new Float32Array((cols + 2) * 3)
  const floorIdx: number[] = []
  for (let i = 1; i <= cols; i++) floorIdx.push(0, i + 1, i)
  const floorGeo = new THREE.BufferGeometry()
  floorGeo.setAttribute('position', new THREE.BufferAttribute(floorPos, 3))
  floorGeo.setIndex(floorIdx)
  const syncFloor = () => {
    for (let i = 0; i <= cols; i++) {
      floorPos[(i + 1) * 3] = formPos[i * 3]
      floorPos[(i + 1) * 3 + 1] = 0.2
      floorPos[(i + 1) * 3 + 2] = formPos[i * 3 + 2]
    }
    floorGeo.attributes.position.needsUpdate = true
    floorGeo.computeVertexNormals()
  }
  syncFloor()

  // --- Profile cage: ribs and rings of the plain, untwisted form (where the morph starts) --------------------------
  const cagePts: number[] = []
  const ribs = 12
  const at = (i: number, j: number) => {
    const k = (j * (cols + 1) + i) * 3
    return [formPos[k], formPos[k + 1], formPos[k + 2]]
  }
  for (let rb = 0; rb < ribs; rb++) {
    const i = Math.round((rb / ribs) * cols)
    for (let j = 0; j < rows; j++) cagePts.push(...at(i, j), ...at(i, j + 1))
  }
  for (const j of [0, rows]) for (let i = 0; i < cols; i++) cagePts.push(...at(i, j), ...at(i + 1, j))
  const cageGeo = new THREE.BufferGeometry()
  cageGeo.setAttribute('position', new THREE.Float32BufferAttribute(cagePts, 3))

  // --- Toolpath, coloured by height, base in blue ------------------------------------------------------------------
  const p: number[] = []
  const c: number[] = []
  const lo = new THREE.Color('#9a3412')
  const hi = new THREE.Color('#fdba74')
  const baseCol = new THREE.Color('#60a5fa')
  const col = new THREE.Color()
  for (let i = 1; i < tp.count; i++) {
    if (tp.kind[i] === MoveKind.Travel) continue
    for (const j of [i - 1, i]) {
      p.push(tp.pos[j * 3], tp.pos[j * 3 + 2], -tp.pos[j * 3 + 1])
      if (tp.kind[i] === MoveKind.Base) col.copy(baseCol)
      else col.copy(lo).lerp(hi, tp.pos[j * 3 + 2] / Math.max(H, 1))
      c.push(col.r, col.g, col.b)
    }
  }
  const pathGeo = new THREE.BufferGeometry()
  pathGeo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  pathGeo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3))
  const pathVerts = p.length / 3

  // --- Printed bead ---------------------------------------------------------------------------------------------
  const bead = buildBead(tp, print.nozzle, print.baseSpacing, print.layerHeight)
  const beadGeo = new THREE.BufferGeometry()
  beadGeo.setAttribute('position', new THREE.BufferAttribute(bead.position, 3))
  beadGeo.setAttribute('normal', new THREE.BufferAttribute(bead.normal, 3))
  beadGeo.setIndex(new THREE.BufferAttribute(bead.index, 1))

  const mats = {
    cage: new THREE.LineBasicMaterial({ color: '#f97316', transparent: true }),
    form: new THREE.MeshStandardMaterial({ color: '#c8825a', roughness: 0.8, transparent: true, side: THREE.DoubleSide }),
    path: new THREE.LineBasicMaterial({ vertexColors: true, transparent: true }),
    bead: new THREE.MeshStandardMaterial({ color: dark ? '#c47a4a' : '#b8683a', roughness: 0.85, transparent: true }),
  }

  const root = new THREE.Group()
  root.add(new THREE.HemisphereLight('#ffffff', dark ? '#1d1d22' : '#d6d3d1', dark ? 1.4 : 1.6))
  const key = new THREE.DirectionalLight('#ffffff', 1.5)
  key.position.set(300, 600, 400)
  const fill = new THREE.DirectionalLight('#ffffff', 0.5)
  fill.position.set(-400, 200, -300)
  root.add(key, fill)
  root.add(new THREE.LineSegments(cageGeo, mats.cage))
  root.add(new THREE.Mesh(formGeo, mats.form), new THREE.Mesh(floorGeo, mats.form))
  // Toolpath and bead are in bed coordinates: shift so the vase's axis sits at the turntable centre.
  const bed = new THREE.Group()
  bed.position.set(-print.originX, 0, print.originY)
  bed.add(new THREE.LineSegments(pathGeo, mats.path), new THREE.Mesh(beadGeo, mats.bead))
  root.add(bed)

  // --- Timeline -------------------------------------------------------------------------------------------------
  const HOLD_PLAIN = 1.5
  const T_TEX = morph.hasTexture ? 3 : 0
  const T_TWIST = morph.hasTwist ? 3 : 0
  const formLen = Math.max(HOLD_PLAIN + T_TEX + T_TWIST + 2.5, 5)
  const lens = [4, formLen, 5, 6]
  const starts = lens.map((_, i) => lens.slice(0, i).reduce((a, b) => a + b, 0))
  const duration = lens.reduce((a, b) => a + b, 0)
  const stages = ['Profile', morph.hasTwist ? 'Form · texture and twist' : morph.hasTexture ? 'Form · texture' : '3D form', 'Toolpath', 'Printed preview'] as const

  /** Opacity of stage i at time t (looping), cross-fading over FADE around each boundary. */
  const opacity = (i: number, t: number) => {
    const u = ((t % duration) + duration) % duration
    let d = u - starts[i]
    if (d < -FADE) d += duration
    if (d > duration - FADE) d -= duration
    const len = lens[i]
    if (d < -FADE / 2 || d > len + FADE / 2) return 0
    return smooth((d + FADE / 2) / FADE) * smooth((len + FADE / 2 - d) / FADE)
  }
  /** Seconds since stage i started in the current loop (negative while it fades in). */
  const local = (i: number, t: number) => {
    const u = ((t % duration) + duration) % duration
    let d = u - starts[i]
    if (d < -FADE) d += duration
    return d
  }

  let lastK = -1
  let lastP = -1
  const target = new THREE.Vector3(0, H * 0.46, 0)
  const fov = (32 * Math.PI) / 180

  const update = (t: number, camera: THREE.PerspectiveCamera, opts: { reduced?: boolean } = {}) => {
    const reduced = !!opts.reduced
    const ops = lens.map((_, i) => opacity(i, t))
    const all = [mats.cage, mats.form, mats.path, mats.bead]
    all.forEach((m, i) => {
      m.opacity = ops[i]
      m.visible = ops[i] > 0.005
      m.depthWrite = ops[i] > 0.98
    })

    // Form: plain → texture grows from the foot up → twist turns in.
    if (ops[1] > 0.005) {
      const u = local(1, t)
      const pT = T_TEX ? smooth((u - HOLD_PLAIN) / T_TEX) : 1
      const kT = T_TWIST ? smooth((u - HOLD_PLAIN - T_TEX) / T_TWIST) : 1
      const pq = Math.round(pT * 400) / 400
      const kq = Math.round(kT * 400) / 400
      if (pq !== lastP || kq !== lastK) {
        lastP = pq
        lastK = kq
        morphPositions(morph, kq, pq, formPos)
        formGeo.attributes.position.needsUpdate = true
        formGeo.computeVertexNormals()
        syncFloor()
      }
    }
    // Toolpath draws itself on over the first 70 % of its stage.
    if (ops[2] > 0.005) {
      const f = smooth(local(2, t) / (lens[2] * 0.7))
      pathGeo.setDrawRange(0, Math.max(2, Math.floor((f * pathVerts) / 2) * 2))
    }

    // Camera: fit the vase to the frame (both ways), then a slow orbit with a gentle rise and dolly.
    const aspect = camera.aspect || 1
    const tanV = Math.tan(fov / 2)
    const distV = (H * 0.62) / tanV
    const distH = (R * 1.25) / (tanV * aspect)
    const dist = Math.max(distV, distH, 80) * (1.2 + (reduced ? 0 : 0.08 * Math.sin(t * 0.21)))
    const az = reduced ? Math.PI / 4 : t * 0.22 + Math.PI / 4
    const el = ((reduced ? 16 : 16 + 9 * Math.sin(t * 0.13)) * Math.PI) / 180
    camera.fov = 32
    camera.near = Math.max(1, dist / 100)
    camera.far = dist * 20
    camera.position.set(Math.cos(az) * Math.cos(el) * dist, target.y + Math.sin(el) * dist, Math.sin(az) * Math.cos(el) * dist)
    camera.lookAt(target)
    camera.updateProjectionMatrix()
    return ops.indexOf(Math.max(...ops))
  }

  const dispose = () => {
    for (const g of [formGeo, floorGeo, cageGeo, pathGeo, beadGeo]) g.dispose()
    for (const m of Object.values(mats)) m.dispose()
  }

  return { root, duration, fade: FADE, stages, update, dispose }
}
