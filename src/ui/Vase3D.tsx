import { useMemo } from 'react'
import * as THREE from 'three'
import type { Surface } from '../core/surface'
import type { Attractor, Project } from '../core/types'
import { useStore } from '../state/store'
import { ATTRACTOR_COLORS } from './AttractorsPanel'
import { getPrinter } from '../core/printers'
import { Scene } from './Scene'
import { LoftEdit3D } from './LoftEdit3D'
import { ShrinkLegend } from './ProfileEditor'

export function buildVaseGeometry(surface: Surface, project: Project) {
  const H = surface.height
  const h = project.print.layerHeight
  const cols = Math.min(Math.max(project.print.pointsPerRev, 96), 480)
  const rows = Math.min(Math.max(Math.ceil((H / h) * 2), 60), 900)
  const { originX: ox, originY: oy } = project.print
  const pos = new Float32Array((rows + 1) * (cols + 1) * 3)
  let k = 0
  // Rows run up to the rim at each angle (level, except on a non-planar loft).
  const tops = Array.from({ length: cols + 1 }, (_, i) => surface.topAt(((i % cols) / cols) * Math.PI * 2))
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const a = (i / cols) * Math.PI * 2
      const z = (tops[i] * j) / rows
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
  // Non-planar loft with the Form tab open: edit the sections here too (the vase turns see-through).
  const tab = useStore((s) => s.sidebarTab)
  const liveLoft = useStore((s) => s.project.design.loft)
  const editing = project.design.source === 'loft' && !!liveLoft && tab === 'form'
  return (
    <div className="relative h-full w-full">
      <Scene
        fitKey={`${project.design.source}|${project.design.mesh?.name ?? ''}|${project.design.section?.name ?? ''}`}
        height={surface.height}
        radius={surface.maxR}
        bedRadius={printer.diameter / 2}
        onPointerMissed={editing ? (e) => !e.shiftKey && useStore.getState().setLoftPicks([]) : undefined}
      >
        <group scale={1 / sc}>
          <mesh geometry={geo.wall}>
            <meshStandardMaterial color="#c8825a" roughness={0.82} metalness={0} side={THREE.DoubleSide} transparent={editing} opacity={editing ? 0.45 : 1} depthWrite={!editing} />
          </mesh>
          {geo.floor && (
            <mesh geometry={geo.floor}>
              <meshStandardMaterial color="#b97550" roughness={0.9} side={THREE.DoubleSide} />
            </mesh>
          )}
          <Attractors3D project={project} surface={surface} />
        </group>
        {editing && (
          <group position={[project.print.originX / sc, 0, -project.print.originY / sc]} userData={{ loftEditor: true }}>
            <LoftEdit3D loft={liveLoft!} />
          </group>
        )}
        {ghost && (
          <mesh geometry={geo.wall} renderOrder={2}>
            <meshBasicMaterial color="#a8a29e" transparent opacity={0.13} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
        )}
      </Scene>
      {ghost && <ShrinkLegend shrinkage={project.design.shrinkage} />}
      {editing && (
        <div className="pointer-events-none absolute bottom-4 left-4 rounded-lg border border-line bg-panel/90 px-3 py-1.5 text-[11px] text-muted backdrop-blur">
          Click a point or a section's curve · Shift-click adds · drag the gumball: arrows move, squares slide, arcs turn, boxes scale · Esc clears
        </div>
      )}
    </div>
  )
}

/**
 * Texture attractors in the 3D view (printed mm, inside the fired-size group): a dot with a faint reach sphere
 * for points, a translucent sheet for planes. Shown while the Texture tab is open or an attractor is selected.
 */
function Attractors3D({ project, surface }: { project: Project; surface: Surface }) {
  const tab = useStore((s) => s.sidebarTab)
  const selectedId = useStore((s) => s.selectedAttractor)
  const list = project.design.texture.attractors
  if (list.length === 0 || (tab !== 'texture' && !selectedId)) return null
  return (
    <>
      {list.map((a) => (
        <Attractor3D key={a.id} a={a} project={project} surface={surface} selected={a.id === selectedId} />
      ))}
    </>
  )
}

function Attractor3D({ a, project, surface, selected }: { a: Attractor; project: Project; surface: Surface; selected: boolean }) {
  const sc = surface.scale
  const { originX: ox, originY: oy } = project.print
  const ang = (a.angle * Math.PI) / 180
  const ux = Math.cos(ang)
  const uy = Math.sin(ang)
  const color = ATTRACTOR_COLORS[a.effect]
  // Print (x, y, z) → three (x, z, −y), scaled to printed mm like the vase.
  const at = (x: number, z: number) => new THREE.Vector3(ox + x * sc * ux, z * sc, -(oy + x * sc * uy))

  const plane = useMemo(() => {
    if (a.kind !== 'plane') return null
    let dx = a.x2 - a.x
    let dz = a.z2 - a.z
    const len = Math.hypot(dx, dz)
    if (len < 1e-6) (dx = 1), (dz = 0)
    else (dx /= len), (dz /= len)
    const e1 = new THREE.Vector3(dx * ux, dz, -dx * uy).normalize() // along the drawn line
    const e2 = new THREE.Vector3(-uy, 0, -ux).normalize() // straight through the view
    const n = new THREE.Vector3().crossVectors(e1, e2).normalize()
    const m = new THREE.Matrix4().makeBasis(e1, e2, n)
    const q = new THREE.Quaternion().setFromRotationMatrix(m)
    const span = (Math.max(len, surface.maxR / sc) + surface.maxR / sc + 40) * sc
    const depth = (2 * surface.maxR / sc + 60) * sc
    const mid = at((a.x + a.x2) / 2, (a.z + a.z2) / 2)
    return { q, span, depth, mid }
  }, [a, sc, ox, oy, surface.maxR])

  if (plane)
    return (
      <mesh position={plane.mid} quaternion={plane.q} renderOrder={3}>
        <planeGeometry args={[plane.span, plane.depth]} />
        <meshBasicMaterial color={color} transparent opacity={selected ? 0.28 : 0.16} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    )
  const p = at(a.x, a.z)
  return (
    <group position={p}>
      <mesh renderOrder={3}>
        <sphereGeometry args={[Math.max(3, surface.maxR * 0.03), 20, 14]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <mesh renderOrder={3}>
        <sphereGeometry args={[a.radius * sc, 32, 20]} />
        <meshBasicMaterial color={color} transparent opacity={selected ? 0.16 : 0.09} depthWrite={false} />
      </mesh>
    </group>
  )
}
