import { useMemo } from 'react'
import * as THREE from 'three'
import type { Surface } from '../core/surface'
import type { Project } from '../core/types'
import { getPrinter } from '../core/printers'
import { Scene } from './Scene'
import { ShrinkLegend } from './ProfileEditor'

export function buildVaseGeometry(surface: Surface, project: Project) {
  const H = surface.height
  const h = project.print.layerHeight
  const cols = Math.min(Math.max(project.print.pointsPerRev, 96), 480)
  const rows = Math.min(Math.max(Math.ceil((H / h) * 2), 60), 900)
  const { originX: ox, originY: oy } = project.print
  const pos = new Float32Array((rows + 1) * (cols + 1) * 3)
  let k = 0
  for (let j = 0; j <= rows; j++) {
    const z = (H * j) / rows
    for (let i = 0; i <= cols; i++) {
      const a = (i / cols) * Math.PI * 2
      const r = surface.radius(a % (Math.PI * 2), z)
      pos[k++] = ox + r * Math.cos(a)
      pos[k++] = z
      pos[k++] = -(oy + r * Math.sin(a))
    }
  }
  const idx: number[] = []
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i
      const b = a + cols + 1
      idx.push(a, a + 1, b, b, a + 1, b + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()

  // Floor (only if there is a base).
  let floor: THREE.BufferGeometry | null = null
  if (project.print.baseLayers > 0) {
    const fp: number[] = [ox, 0.2, -oy]
    for (let i = 0; i <= cols; i++) {
      const a = (i / cols) * Math.PI * 2
      const r = surface.radius(a % (Math.PI * 2), 0)
      fp.push(ox + r * Math.cos(a), 0.2, -(oy + r * Math.sin(a)))
    }
    const fi: number[] = []
    for (let i = 1; i <= cols; i++) fi.push(0, i + 1, i)
    floor = new THREE.BufferGeometry()
    floor.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3))
    floor.setIndex(fi)
    floor.computeVertexNormals()
  }
  return { wall: g, floor }
}

export function Vase3D({ project, surface }: { project: Project; surface: Surface }) {
  const geo = useMemo(() => buildVaseGeometry(surface, project), [surface, project])
  const printer = getPrinter(project.design.printerId)
  // The solid shows the fired size (as in the Profile view); a faint ghost shows the printed size.
  const sc = surface.scale
  const ghost = sc > 1.0001
  return (
    <div className="relative h-full w-full">
      <Scene fitKey={`${project.design.source}|${project.design.mesh?.name ?? ''}|${project.design.section?.name ?? ''}`} height={surface.height} radius={surface.maxR} bedRadius={printer.diameter / 2}>
        <group scale={1 / sc}>
          <mesh geometry={geo.wall}>
            <meshStandardMaterial color="#c8825a" roughness={0.82} metalness={0} side={THREE.DoubleSide} />
          </mesh>
          {geo.floor && (
            <mesh geometry={geo.floor}>
              <meshStandardMaterial color="#b97550" roughness={0.9} side={THREE.DoubleSide} />
            </mesh>
          )}
        </group>
        {ghost && (
          <mesh geometry={geo.wall} renderOrder={2}>
            <meshBasicMaterial color="#a8a29e" transparent opacity={0.13} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
        )}
      </Scene>
      {ghost && <ShrinkLegend shrinkage={project.design.shrinkage} />}
    </div>
  )
}
