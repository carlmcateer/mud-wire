import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { buildBead } from '../core/bead'
import { getPrinter } from '../core/printers'
import type { Toolpath } from '../core/toolpath'
import type { Project } from '../core/types'
import { PlaybackBar, usePlayback } from './Playback'
import { Scene } from './Scene'
import { useResolvedTheme } from './theme'

export const CLAY = { light: '#b8683a', dark: '#c47a4a' }

/** The printed clay bead as a mesh: geometry built once per toolpath. */
export function useBeadGeometry(tp: Toolpath, project: Project) {
  const { nozzle, baseSpacing, layerHeight } = project.print
  return useMemo(() => {
    const bead = buildBead(tp, nozzle, baseSpacing, layerHeight)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(bead.position, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(bead.normal, 3))
    g.setIndex(new THREE.BufferAttribute(bead.index, 1))
    g.computeBoundingSphere()
    return { geometry: g, drawUpTo: bead.drawUpTo, thinned: bead.thinned }
  }, [tp, nozzle, baseSpacing, layerHeight])
}

export function PreviewView({ project, tp }: { project: Project; tp: Toolpath }) {
  const dark = useResolvedTheme() === 'dark'
  const printer = getPrinter(project.design.printerId)
  const pb = usePlayback(tp)
  const { geometry, drawUpTo, thinned } = useBeadGeometry(tp, project)
  useEffect(() => () => geometry.dispose(), [geometry])

  const upto = Math.max(0, Math.min(pb.upto, tp.count - 1))
  geometry.setDrawRange(0, drawUpTo[upto] ?? 0)
  const i = upto
  const nozzleAt: [number, number, number] = [tp.pos[i * 3], tp.pos[i * 3 + 2], -tp.pos[i * 3 + 1]]

  return (
    <div className="relative h-full w-full">
      <Scene fitKey={`${project.design.source}|${project.design.mesh?.name ?? ''}|${project.design.section?.name ?? ''}`} height={tp.stats.height} radius={tp.stats.maxDiameter / 2} bedRadius={printer.diameter / 2}>
        <mesh geometry={geometry}>
          <meshStandardMaterial color={dark ? CLAY.dark : CLAY.light} roughness={0.85} metalness={0} />
        </mesh>
        {pb.upto < tp.count - 1 && (
          <mesh position={[nozzleAt[0], nozzleAt[1] + 9, nozzleAt[2]]} rotation={[Math.PI, 0, 0]}>
            <coneGeometry args={[4, 18, 24]} />
            <meshStandardMaterial color={dark ? '#e4e4e7' : '#3f3f46'} metalness={0.4} roughness={0.4} />
          </mesh>
        )}
      </Scene>
      <PlaybackBar pb={pb} tp={tp} layerHeight={project.print.layerHeight} />
      <div className="pointer-events-none absolute left-4 top-4 rounded-lg border border-line bg-panel/90 px-3 py-1.5 text-[11px] text-muted backdrop-blur">
        Printed clay · {project.print.nozzle} mm bead × {project.print.layerHeight} mm layers
        {thinned && ' · simplified for display'}
      </div>
    </div>
  )
}
