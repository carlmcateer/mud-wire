import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { Surface } from '../core/surface'
import { MoveKind, type Toolpath } from '../core/toolpath'
import type { Project } from '../core/types'
import { useStore } from '../state/store'
import { CLAY, useBeadGeometry } from './PreviewView'
import { useResolvedTheme } from './theme'
import { buildVaseGeometry } from './Vase3D'

const STAGES = ['Profile', '3D form', 'Toolpath', 'Printed preview'] as const
const HOLD = 6 // seconds per stage
const FADE = 1.6 // seconds of cross-fade

const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))

/** Opacity of stage i at time t (looping), with cross-fades between stages. */
function stageOpacity(i: number, t: number) {
  const n = STAGES.length
  const cycle = n * HOLD
  const u = ((t % cycle) + cycle) % cycle
  const start = i * HOLD
  // Distance into this stage's window (wrapping), fade in at the start and out at the end.
  let d = u - start
  if (d < -FADE) d += cycle
  if (d > cycle - FADE) d -= cycle
  if (d < -FADE / 2 || d > HOLD + FADE / 2) return 0
  return smooth((d + FADE / 2) / FADE) * smooth((HOLD + FADE / 2 - d) / FADE)
}

function Stage({ project, surface, tp, reduced, onStage }: { project: Project; surface: Surface; tp: Toolpath; reduced: boolean; onStage: (i: number) => void }) {
  const dark = useResolvedTheme() === 'dark'
  const camera = useThree((s) => s.camera)
  const H = surface.height
  const R = surface.maxR
  const vase = useMemo(() => buildVaseGeometry(surface, project), [surface, project])
  const bead = useBeadGeometry(tp, project)

  // Profile cage: the profile curve repeated around the axis, plus rim and foot rings.
  const cage = useMemo(() => {
    const pts: number[] = []
    const ribs = 12
    const steps = 120
    for (let k = 0; k < ribs; k++) {
      const a = (k / ribs) * Math.PI * 2
      for (let j = 0; j < steps; j++) {
        for (const jj of [j, j + 1]) {
          const z = (H * jj) / steps
          const r = surface.plain(a, z)
          pts.push(r * Math.cos(a), z, -r * Math.sin(a))
        }
      }
    }
    for (const z of [0, H]) {
      for (let j = 0; j < 96; j++) {
        for (const jj of [j, j + 1]) {
          const a = (jj / 96) * Math.PI * 2
          const r = surface.plain(a, z)
          pts.push(r * Math.cos(a), z, -r * Math.sin(a))
        }
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    return g
  }, [surface, H])

  const path = useMemo(() => {
    const p: number[] = []
    const c: number[] = []
    const lo = new THREE.Color('#9a3412')
    const hi = new THREE.Color('#fdba74')
    const base = new THREE.Color('#60a5fa')
    const col = new THREE.Color()
    for (let i = 1; i < tp.count; i++) {
      if (tp.kind[i] === MoveKind.Travel) continue
      for (const j of [i - 1, i]) {
        p.push(tp.pos[j * 3], tp.pos[j * 3 + 2], -tp.pos[j * 3 + 1])
        if (tp.kind[i] === MoveKind.Base) col.copy(base)
        else col.copy(lo).lerp(hi, tp.pos[j * 3 + 2] / Math.max(H, 1))
        c.push(col.r, col.g, col.b)
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3))
    return g
  }, [tp, H])

  useEffect(
    () => () => {
      vase.wall.dispose()
      vase.floor?.dispose()
      cage.dispose()
      path.dispose()
      bead.geometry.dispose()
    },
    [vase, cage, path, bead],
  )

  const mats = useMemo(
    () => ({
      cage: new THREE.LineBasicMaterial({ color: '#f97316', transparent: true }),
      solid: new THREE.MeshStandardMaterial({ color: '#c8825a', roughness: 0.8, transparent: true, side: THREE.DoubleSide }),
      path: new THREE.LineBasicMaterial({ vertexColors: true, transparent: true }),
      bead: new THREE.MeshStandardMaterial({ color: dark ? CLAY.dark : CLAY.light, roughness: 0.85, transparent: true }),
    }),
    [dark],
  )
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats])

  const t0 = useRef<number | null>(null)
  const lastStage = useRef(-1)
  bead.geometry.setDrawRange(0, Infinity)
  useFrame(({ clock }) => {
    if (t0.current === null) t0.current = clock.elapsedTime
    const t = clock.elapsedTime - t0.current
    const ops = STAGES.map((_, i) => stageOpacity(i, t))
    const all = [mats.cage, mats.solid, mats.path, mats.bead]
    all.forEach((m, i) => {
      m.opacity = ops[i]
      m.visible = ops[i] > 0.005
      m.depthWrite = ops[i] > 0.98
    })
    const cur = ops.indexOf(Math.max(...ops))
    if (cur !== lastStage.current) {
      lastStage.current = cur
      onStage(cur)
    }
    // Camera: slow orbit, gentle rise and fall, and a slow dolly in and out.
    const size = Math.max(H, R * 2.2, 60)
    const dist = size * (3.1 + (reduced ? 0 : 0.35 * Math.sin(t * 0.21)))
    const a = reduced ? Math.PI / 4 : t * 0.22 + Math.PI / 4
    const elev = H * (0.55 + (reduced ? 0 : 0.35 * Math.sin(t * 0.13)))
    camera.position.set(Math.cos(a) * dist * 0.75, elev + dist * 0.25, Math.sin(a) * dist * 0.75)
    camera.lookAt(0, H * 0.45, 0)
  })

  return (
    <>
      <lineSegments geometry={cage} material={mats.cage} />
      {/* Vase, toolpath and bead are in bed coordinates: shift so the vase's axis is at the turntable centre. */}
      <group position={[-project.print.originX, 0, project.print.originY]}>
        <mesh geometry={vase.wall} material={mats.solid} />
        {vase.floor && <mesh geometry={vase.floor} material={mats.solid} />}
        <lineSegments geometry={path} material={mats.path} />
        <mesh geometry={bead.geometry} material={mats.bead} />
      </group>
    </>
  )
}

/** Full-view showcase: a slow turntable that cross-fades profile → 3D → toolpath → printed preview. */
export function Showcase({ project, surface, tp }: { project: Project; surface: Surface; tp: Toolpath }) {
  const setShowcase = useStore((s) => s.setShowcase)
  const dark = useResolvedTheme() === 'dark'
  const [stage, setStage] = useState(0)
  const reduced = useMemo(() => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setShowcase(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setShowcase])
  return (
    <div className="absolute inset-0 z-30 cursor-pointer" onClick={() => setShowcase(false)} role="dialog" aria-label="Showcase">
      <Canvas dpr={[1, 2]} camera={{ fov: 32, near: 1, far: 20000 }} gl={{ antialias: true }}>
        <color attach="background" args={[dark ? '#0b0b0d' : '#f5f4f1']} />
        <hemisphereLight args={['#ffffff', dark ? '#1d1d22' : '#d6d3d1', dark ? 1.4 : 1.6]} />
        <directionalLight position={[300, 600, 400]} intensity={1.5} />
        <directionalLight position={[-400, 200, -300]} intensity={0.5} />
        <Stage project={project} surface={surface} tp={tp} reduced={reduced} onStage={setStage} />
      </Canvas>
      <div className="pointer-events-none absolute bottom-6 left-6">
        <div className="text-lg font-semibold tracking-tight">{project.design.name || 'Untitled vase'}</div>
        <div className="mt-0.5 text-xs text-muted">{STAGES[stage]}</div>
      </div>
      <div className="pointer-events-none absolute right-6 top-5 rounded-full border border-line bg-panel/80 px-3 py-1 text-[11px] text-muted backdrop-blur">
        Esc or click to stop
      </div>
    </div>
  )
}
