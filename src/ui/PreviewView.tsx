import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { buildBead } from '../core/bead'
import { getPrinter } from '../core/printers'
import { MoveKind, type Toolpath } from '../core/toolpath'
import type { Project } from '../core/types'
import { PlaybackBar, usePlayback } from './Playback'
import { Scene } from './Scene'
import { flowColor, relativeFlow } from '../core/flow'
import { useStore } from '../state/store'
import { FlowLegend } from './FlowLegend'
import { useResolvedTheme } from './theme'

export const CLAY = { light: '#b8683a', dark: '#c47a4a' }

/** The printed clay bead as a mesh: geometry built once per toolpath. With `heat`, coloured by the flow heatmap. */
export function useBeadGeometry(tp: Toolpath, project: Project, heat = false) {
  const { nozzle, baseSpacing, layerHeight } = project.print
  const print = project.print
  const loft = project.design.source === 'loft'
  return useMemo(() => {
    let pointColor: ((i: number) => [number, number, number]) | undefined
    const flow = heat || loft ? relativeFlow(tp, print) : null
    if (heat && flow) {
      const c = new THREE.Color()
      pointColor = (i) => {
        c.setRGB(...flowColor(flow[i]), THREE.SRGBColorSpace)
        return [c.r, c.g, c.b]
      }
    }
    // Non-planar loft: each bead is as tall as the gap down to the lap below (E follows it, so the flow does too).
    const heightAt =
      loft && flow ? (i: number) => (tp.kind[i] === MoveKind.Wall ? layerHeight * Math.min(Math.max(flow[i] || 1, 0.15), 3) : layerHeight) : undefined
    const bead = buildBead(tp, nozzle, baseSpacing, layerHeight, undefined, pointColor, heightAt)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(bead.position, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(bead.normal, 3))
    if (bead.color) g.setAttribute('color', new THREE.BufferAttribute(bead.color, 3))
    g.setIndex(new THREE.BufferAttribute(bead.index, 1))
    g.computeBoundingSphere()
    return { geometry: g, drawUpTo: bead.drawUpTo, thinned: bead.thinned }
    // The flow settings only matter with the heatmap on (`heat && print` stays `false` otherwise).
  }, [tp, nozzle, baseSpacing, layerHeight, heat, loft, (heat || loft) && print])
}

export function PreviewView({ project, tp }: { project: Project; tp: Toolpath }) {
  const dark = useResolvedTheme() === 'dark'
  const printer = getPrinter(project.design.printerId)
  const pb = usePlayback(tp)
  const heat = useStore((s) => s.flowHeatmap)
  const { geometry, drawUpTo, thinned } = useBeadGeometry(tp, project, heat)
  useEffect(() => () => geometry.dispose(), [geometry])

  const upto = Math.max(0, Math.min(pb.upto, tp.count - 1))
  geometry.setDrawRange(0, drawUpTo[upto] ?? 0)
  const i = upto
  const nozzleAt: [number, number, number] = [tp.pos[i * 3], tp.pos[i * 3 + 2], -tp.pos[i * 3 + 1]]

  return (
    <div className="relative h-full w-full">
      <Scene fitKey={`${project.design.source}|${project.design.mesh?.name ?? ''}|${project.design.section?.name ?? ''}`} height={tp.stats.height} radius={tp.stats.maxDiameter / 2} bedRadius={printer.diameter / 2}>
        <mesh geometry={geometry}>
          {heat ? (
            <meshStandardMaterial key="heat" vertexColors roughness={0.7} metalness={0} />
          ) : (
            <meshStandardMaterial key="clay" color={dark ? CLAY.dark : CLAY.light} roughness={0.85} metalness={0} />
          )}
        </mesh>
        {pb.upto < tp.count - 1 && (
          <mesh position={[nozzleAt[0], nozzleAt[1] + 9, nozzleAt[2]]} rotation={[Math.PI, 0, 0]}>
            <coneGeometry args={[4, 18, 24]} />
            <meshStandardMaterial color={dark ? '#e4e4e7' : '#3f3f46'} metalness={0.4} roughness={0.4} />
          </mesh>
        )}
      </Scene>
      <PlaybackBar pb={pb} tp={tp} layerHeight={project.print.layerHeight} />
      {heat && <FlowLegend />}
      <div className={`pointer-events-none absolute left-4 top-4 rounded-lg border border-line bg-panel/90 px-3 py-1.5 text-[11px] text-muted backdrop-blur ${heat ? 'hidden md:block' : ''}`}>
        Printed clay · {project.print.nozzle} mm bead × {project.print.layerHeight} mm layers
        {thinned && ' · simplified for display'}
      </div>
    </div>
  )
}
