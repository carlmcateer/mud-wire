import { useEffect, useMemo, useRef, useState } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { Line2 } from 'three/examples/jsm/lines/Line2.js'
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { Pause, Play, SkipBack } from 'lucide-react'
import { formatDuration } from '../core/gcode'
import { getPrinter } from '../core/printers'
import { MoveKind, type Toolpath } from '../core/toolpath'
import type { Project } from '../core/types'
import { Scene } from './Scene'
import { useResolvedTheme } from './theme'

const SPEEDS = [10, 50, 200, 1000]

function colorsFor(tp: Toolpath, dark: boolean) {
  const n = tp.count
  const col = new Float32Array(n * 3)
  const lo = new THREE.Color(dark ? '#7c2d12' : '#9a3412')
  const hi = new THREE.Color(dark ? '#fdba74' : '#fb923c')
  const base = new THREE.Color(dark ? '#60a5fa' : '#2563eb')
  const travel = new THREE.Color('#a1a1aa')
  const H = Math.max(tp.stats.height, 1)
  const c = new THREE.Color()
  for (let i = 0; i < n; i++) {
    const k = tp.kind[i]
    if (k === MoveKind.Base) c.copy(base)
    else if (k === MoveKind.Travel) c.copy(travel)
    else c.copy(lo).lerp(hi, tp.pos[i * 3 + 2] / H)
    col[i * 3] = c.r
    col[i * 3 + 1] = c.g
    col[i * 3 + 2] = c.b
  }
  return col
}

function Path({ tp, upto, dark }: { tp: Toolpath; upto: number; dark: boolean }) {
  const size = useThree((s) => s.size)
  const { line, ghost, material } = useMemo(() => {
    const p = new Float32Array(tp.count * 3)
    for (let i = 0; i < tp.count; i++) {
      p[i * 3] = tp.pos[i * 3]
      p[i * 3 + 1] = tp.pos[i * 3 + 2]
      p[i * 3 + 2] = -tp.pos[i * 3 + 1]
    }
    const g = new LineGeometry()
    g.setPositions(p)
    g.setColors(colorsFor(tp, dark))
    const material = new LineMaterial({ linewidth: 2, vertexColors: true, worldUnits: false })
    const line = new Line2(g, material)
    const gg = new THREE.BufferGeometry()
    gg.setAttribute('position', new THREE.BufferAttribute(p, 3))
    const ghost = new THREE.Line(gg, new THREE.LineBasicMaterial({ color: dark ? '#52525b' : '#a8a29e', transparent: true, opacity: 0.25 }))
    return { line, ghost, material }
  }, [tp, dark])

  useEffect(() => {
    material.resolution.set(size.width, size.height)
  }, [material, size])

  useEffect(
    () => () => {
      line.geometry.dispose()
      material.dispose()
      ghost.geometry.dispose()
      ;(ghost.material as THREE.Material).dispose()
    },
    [line, ghost, material],
  )

  // Draw only the segments up to the scrubber position.
  ;(line.geometry as LineGeometry).instanceCount = Math.max(0, Math.min(upto, tp.count - 1))
  ghost.visible = upto < tp.count - 1

  const i = Math.max(0, Math.min(upto, tp.count - 1))
  const nozzle: [number, number, number] = [tp.pos[i * 3], tp.pos[i * 3 + 2], -tp.pos[i * 3 + 1]]
  return (
    <>
      <primitive object={ghost} />
      <primitive object={line} />
      {upto < tp.count - 1 && (
        <mesh position={[nozzle[0], nozzle[1] + 9, nozzle[2]]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[4, 18, 24]} />
          <meshStandardMaterial color={dark ? '#e4e4e7' : '#3f3f46'} metalness={0.4} roughness={0.4} />
        </mesh>
      )}
    </>
  )
}

function findIndex(time: Float32Array, t: number) {
  let lo = 0
  let hi = time.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (time[mid] < t) lo = mid + 1
    else hi = mid
  }
  return lo
}

export function ToolpathView({ project, tp }: { project: Project; tp: Toolpath }) {
  const dark = useResolvedTheme() === 'dark'
  const printer = getPrinter(project.design.printerId)
  const total = tp.stats.time
  const [frac, setFrac] = useState(1)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(200)
  const raf = useRef(0)

  useEffect(() => {
    if (!playing) return
    let last = performance.now()
    const tick = (now: number) => {
      const dt = (now - last) / 1000
      last = now
      setFrac((f) => {
        const next = f + (dt * speed) / Math.max(total, 1)
        if (next >= 1) {
          setPlaying(false)
          return 1
        }
        return next
      })
      raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf.current)
  }, [playing, speed, total])

  const upto = frac >= 1 ? tp.count - 1 : findIndex(tp.time, frac * total)
  const z = tp.pos[Math.min(upto, tp.count - 1) * 3 + 2] ?? 0
  const layer = Math.max(0, Math.floor(z / project.print.layerHeight + 1e-6))

  return (
    <div className="relative h-full w-full">
      <Scene fitKey={`${project.design.source}|${project.design.mesh?.name ?? ''}|${project.design.section?.name ?? ''}`} height={tp.stats.height} radius={tp.stats.maxDiameter / 2} bedRadius={printer.diameter / 2}>
        <Path tp={tp} upto={upto} dark={dark} />
      </Scene>

      <div className="absolute inset-x-4 bottom-4 mx-auto flex max-w-3xl items-center gap-3 rounded-xl border border-line bg-panel/90 px-3 py-2 shadow-lg backdrop-blur">
        <button
          type="button"
          title="Restart"
          onClick={() => {
            setFrac(0)
            setPlaying(true)
          }}
          className="rounded-md p-1.5 text-muted hover:bg-panel-2 hover:text-fg"
        >
          <SkipBack size={16} />
        </button>
        <button
          type="button"
          title={playing ? 'Pause' : 'Play'}
          onClick={() => {
            if (!playing && frac >= 1) setFrac(0)
            setPlaying(!playing)
          }}
          className="rounded-full bg-accent p-2 text-accent-fg hover:brightness-110"
        >
          {playing ? <Pause size={16} /> : <Play size={16} />}
        </button>
        <input
          type="range"
          aria-label="Toolpath progress"
          min={0}
          max={1000}
          value={Math.round(frac * 1000)}
          onChange={(e) => {
            setPlaying(false)
            setFrac(Number(e.target.value) / 1000)
          }}
          className="h-1.5 flex-1 cursor-pointer"
        />
        <div className="w-44 text-right text-[11px] leading-tight tabular-nums text-muted">
          <div>
            Layer {layer} · Z {z.toFixed(1)} mm
          </div>
          <div>
            {formatDuration(frac * total)} / {formatDuration(total)}
          </div>
        </div>
        <select
          value={speed}
          onChange={(e) => setSpeed(Number(e.target.value))}
          title="Simulation speed"
          className="rounded-md border border-line bg-panel-2 px-1.5 py-1 text-xs outline-none"
        >
          {SPEEDS.map((s) => (
            <option key={s} value={s}>
              {s}×
            </option>
          ))}
        </select>
      </div>

      <div className="pointer-events-none absolute left-4 top-4 flex gap-3 rounded-lg border border-line bg-panel/90 px-3 py-1.5 text-[11px] text-muted backdrop-blur">
        <span className="flex items-center gap-1.5">
          <i className="inline-block h-2 w-3 rounded-sm" style={{ background: dark ? '#60a5fa' : '#2563eb' }} /> Base
        </span>
        <span className="flex items-center gap-1.5">
          <i className="inline-block h-2 w-3 rounded-sm" style={{ background: 'linear-gradient(90deg,#9a3412,#fb923c)' }} /> Wall (by height)
        </span>
      </div>
    </div>
  )
}
