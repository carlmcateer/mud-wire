import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { buildBead } from '../core/bead'
import { getPrinter } from '../core/printers'
import { MoveKind, type Toolpath } from '../core/toolpath'
import type { Project } from '../core/types'
import { PlaybackBar, usePlayback } from './Playback'
import { Scene } from './Scene'
import { flowColor } from '../core/flow'
import { useFlowScale } from './useFlowScale'
import { useStore } from '../state/store'
import { FlowLegend } from './FlowLegend'
import { useResolvedTheme } from './theme'
import { CollisionPanel } from './CollisionPanel'
import { FocusOn, NozzleMesh, useCollisionJump } from './nozzleView'

export const CLAY = { light: '#b8683a', dark: '#c47a4a' }

const HIT: [number, number, number] = (() => {
  const c = new THREE.Color('#ef4444')
  return [c.r, c.g, c.b]
})()

/**
 * The printed clay bead as a mesh: geometry built once per toolpath. With `heat`, coloured by the flow heatmap; with
 * `hits` (collision depth per move), moves where the nozzle hits earlier clay are red.
 */
export function useBeadGeometry(tp: Toolpath, project: Project, heat = false, hits: Float32Array | null = null, clay = CLAY.light) {
  const { nozzle, baseSpacing, layerHeight } = project.print
  const print = project.print
  const loft = project.design.source === 'loft'
  const { flow, span } = useFlowScale(tp, print, heat || loft)
  const geo = useMemo(() => {
    let pointColor: ((i: number) => [number, number, number]) | undefined
    const anyHit = !!hits && hits.some((v) => v > 0)
    if ((heat && flow) || anyHit) {
      const c = new THREE.Color()
      const plain = new THREE.Color(clay)
      pointColor = (i) => {
        if (anyHit && hits![i] > 0) return HIT
        if (heat && flow) c.setRGB(...flowColor(flow[i], span), THREE.SRGBColorSpace)
        else c.copy(plain)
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
    return { geometry: g, drawUpTo: bead.drawUpTo, thinned: bead.thinned, colored: !!bead.color }
  }, [tp, nozzle, baseSpacing, layerHeight, heat, loft, flow, heat && span, hits, clay])
  return { ...geo, span }
}

export function PreviewView({ project, tp }: { project: Project; tp: Toolpath }) {
  const dark = useResolvedTheme() === 'dark'
  const printer = getPrinter(project.design.printerId)
  const pb = usePlayback(tp)
  const heat = useStore((s) => s.flowHeatmap)
  const showHits = useStore((s) => s.showCollisions)
  const hits = showHits ? (tp.collisions?.depth ?? null) : null
  const { geometry, drawUpTo, thinned, span, colored } = useBeadGeometry(tp, project, heat, hits, dark ? CLAY.dark : CLAY.light)
  const { focus, jump } = useCollisionJump(tp, pb)
  useEffect(() => () => geometry.dispose(), [geometry])

  const upto = Math.max(0, Math.min(pb.upto, tp.count - 1))
  geometry.setDrawRange(0, drawUpTo[upto] ?? 0)
  const i = upto
  const nozzleAt: [number, number, number] = [tp.pos[i * 3], tp.pos[i * 3 + 2], -tp.pos[i * 3 + 1]]

  return (
    <div className="relative h-full w-full">
      <Scene fitKey={`${project.design.source}|${project.design.mesh?.name ?? ''}|${project.design.section?.name ?? ''}`} height={tp.stats.height} radius={tp.stats.maxDiameter / 2} bedRadius={printer.diameter / 2}>
        <mesh geometry={geometry}>
          {colored ? (
            <meshStandardMaterial key="heat" vertexColors roughness={0.7} metalness={0} />
          ) : (
            <meshStandardMaterial key="clay" color={dark ? CLAY.dark : CLAY.light} roughness={0.85} metalness={0} />
          )}
        </mesh>
        {pb.upto < tp.count - 1 && <NozzleMesh print={project.print} at={nozzleAt} hit={!!hits && hits[i] > 0} dark={dark} />}
        <FocusOn target={focus?.target ?? null} angle={focus?.angle ?? 0} nonce={focus?.nonce ?? 0} />
      </Scene>
      <CollisionPanel tp={tp} allowance={project.print.collisionAllowance} selected={focus?.index ?? null} onJump={jump} />
      <PlaybackBar pb={pb} tp={tp} layerHeight={project.print.layerHeight} />
      {heat && <FlowLegend span={span} />}
      <div className={`pointer-events-none absolute left-4 top-4 rounded-lg border border-line bg-panel/90 px-3 py-1.5 text-[11px] text-muted backdrop-blur ${heat ? 'hidden md:block' : ''}`}>
        Printed clay · {project.print.nozzle} mm bead × {project.print.layerHeight} mm layers
        {thinned && ' · simplified for display'}
        {hits && (tp.collisions?.total ?? 0) > 0 && <> · <span className="text-[#ef4444]">red: nozzle hits clay</span></>}
      </div>
    </div>
  )
}
