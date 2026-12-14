import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { Line2 } from 'three/examples/jsm/lines/Line2.js'
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { getPrinter } from '../core/printers'
import { MoveKind, type Toolpath } from '../core/toolpath'
import type { Project } from '../core/types'
import { Scene } from './Scene'
import { flowColor } from '../core/flow'
import { useFlowScale } from './useFlowScale'
import { useStore } from '../state/store'
import { FlowLegend } from './FlowLegend'
import { PlaybackBar, usePlayback } from './Playback'
import { useResolvedTheme } from './theme'

function colorsFor(tp: Toolpath, dark: boolean, flow: Float32Array | null, span: number) {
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
    if (k === MoveKind.Travel) c.copy(travel)
    else if (flow) c.setRGB(...flowColor(flow[i], span), THREE.SRGBColorSpace)
    else if (k === MoveKind.Base) c.copy(base)
    else c.copy(lo).lerp(hi, tp.pos[i * 3 + 2] / H)
    col[i * 3] = c.r
    col[i * 3 + 1] = c.g
    col[i * 3 + 2] = c.b
  }
  return col
}

function Path({ tp, upto, dark, flow, span }: { tp: Toolpath; upto: number; dark: boolean; flow: Float32Array | null; span: number }) {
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
    g.setColors(colorsFor(tp, dark, flow, span))
    const material = new LineMaterial({ linewidth: 2, vertexColors: true, worldUnits: false })
    const line = new Line2(g, material)
    const gg = new THREE.BufferGeometry()
    gg.setAttribute('position', new THREE.BufferAttribute(p, 3))
    const ghost = new THREE.Line(gg, new THREE.LineBasicMaterial({ color: dark ? '#52525b' : '#a8a29e', transparent: true, opacity: 0.25 }))
    return { line, ghost, material }
  }, [tp, dark, flow, span])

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

export function ToolpathView({ project, tp }: { project: Project; tp: Toolpath }) {
  const dark = useResolvedTheme() === 'dark'
  const printer = getPrinter(project.design.printerId)
  const pb = usePlayback(tp)
  const heat = useStore((s) => s.flowHeatmap)
  const { flow, span } = useFlowScale(tp, project.print, heat)

  return (
    <div className="relative h-full w-full">
      <Scene fitKey={`${project.design.source}|${project.design.mesh?.name ?? ''}|${project.design.section?.name ?? ''}`} height={tp.stats.height} radius={tp.stats.maxDiameter / 2} bedRadius={printer.diameter / 2}>
        <Path tp={tp} upto={pb.upto} dark={dark} flow={flow} span={span} />
      </Scene>
      <PlaybackBar pb={pb} tp={tp} layerHeight={project.print.layerHeight} />

      {heat && <FlowLegend span={span} />}
      {!heat && <div className="pointer-events-none absolute left-4 top-4 flex gap-3 rounded-lg border border-line bg-panel/90 px-3 py-1.5 text-[11px] text-muted backdrop-blur">
        <span className="flex items-center gap-1.5">
          <i className="inline-block h-2 w-3 rounded-sm" style={{ background: dark ? '#60a5fa' : '#2563eb' }} /> Base
        </span>
        <span className="flex items-center gap-1.5">
          <i className="inline-block h-2 w-3 rounded-sm" style={{ background: 'linear-gradient(90deg,#9a3412,#fb923c)' }} /> Wall (by height)
        </span>
      </div>}
    </div>
  )
}
