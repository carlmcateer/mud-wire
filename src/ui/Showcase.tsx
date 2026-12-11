import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import type * as THREE from 'three'
import type { Surface } from '../core/surface'
import type { Toolpath } from '../core/toolpath'
import type { Project } from '../core/types'
import { useStore } from '../state/store'
import { useResolvedTheme } from './theme'
import { createShowcaseScene } from './showcaseScene'

function Stage({ project, surface, tp, reduced, onStage }: { project: Project; surface: Surface; tp: Toolpath; reduced: boolean; onStage: (label: string) => void }) {
  const dark = useResolvedTheme() === 'dark'
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const sc = useMemo(() => createShowcaseScene({ project, surface, tp, dark }), [project, surface, tp, dark])
  useEffect(() => () => sc.dispose(), [sc])
  const t0 = useRef<number | null>(null)
  const last = useRef(-1)
  useFrame(({ clock }) => {
    if (t0.current === null) t0.current = clock.elapsedTime - sc.fade / 2
    const i = sc.update(clock.elapsedTime - t0.current, camera, { reduced })
    if (i !== last.current) {
      last.current = i
      onStage(sc.stages[i])
    }
  })
  return <primitive object={sc.root} />
}

/** Full-view showcase: a slow turntable — profile, the form growing its texture and twist, the toolpath, the printed preview. */
export function Showcase({ project, surface, tp }: { project: Project; surface: Surface; tp: Toolpath }) {
  const setShowcase = useStore((s) => s.setShowcase)
  const dark = useResolvedTheme() === 'dark'
  const [stage, setStage] = useState('')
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
        <Stage project={project} surface={surface} tp={tp} reduced={reduced} onStage={setStage} />
      </Canvas>
      <div className="pointer-events-none absolute bottom-6 left-6">
        <div className="text-lg font-semibold tracking-tight">{project.design.name || 'Untitled vase'}</div>
        <div className="mt-0.5 text-xs text-muted">{stage}</div>
      </div>
      <div className="pointer-events-none absolute right-6 top-5 rounded-full border border-line bg-panel/80 px-3 py-1 text-[11px] text-muted backdrop-blur">
        Esc or click to stop
      </div>
    </div>
  )
}
