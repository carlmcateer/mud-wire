import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { Line } from '@react-three/drei'
import * as THREE from 'three'
import { degreeFor, linkedPoints, sampleClosed, toolOffset } from '../core/loft'
import { displayPos, drawnPivotOf, sectionRefs, type Axis, type LoftXform, type PointRef, type Vec3 } from '../core/loftEdit'
import type { LoftData } from '../core/types'
import { useStore } from '../state/store'
import { AXIS_COLOR, pickOnDown, sameRef, useSelectAll, useXformDrag } from './loftPicking'

/** Print (x, y, z) → three.js (x, z, −y). */
const T = (v: Vec3) => new THREE.Vector3(v[0], v[2], -v[1])
/** three.js → print. */
const P = (v: THREE.Vector3): Vec3 => [v.x, -v.z, v.y]
const AXES: Vec3[] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
]
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const scl = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k]
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a: Vec3): Vec3 => scl(a, 1 / (Math.hypot(...a) || 1))

type Kind = 'move' | 'plane' | 'rotate' | 'scale' | 'free'

/**
 * Loft editing in the 3D view (design mm; the parent group puts it on the vase): every section's curve and control
 * points, picked by clicking (Shift adds or removes; clicking a curve picks its whole section), and a Rhino-style
 * gumball on the picks: arrows move along an axis, squares in a plane, arcs rotate, boxes scale.
 */
export function LoftEdit3D({ loft }: { loft: LoftData }) {
  const picks = useStore((s) => s.loftPicks)
  const deg = degreeFor(loft.continuity)

  const curves = useMemo(
    () =>
      loft.sections.map((sec) => {
        const pts = sampleClosed(sec.points, deg, 200).map(([x, y, dz]) => T([x, y, sec.z + dz + toolOffset(sec, x, y)]))
        return [...pts, pts[0]]
      }),
    [loft, deg],
  )

  const linked = useMemo(() => {
    const out: PointRef[] = []
    for (const r of picks) {
      const sec = loft.sections[r.s]
      if (sec?.symmetry && sec.points[r.i]) for (const i of linkedPoints(sec.points, r.i, sec.symmetry)) out.push({ s: r.s, i })
    }
    return out
  }, [picks, loft])

  const xd = useXformDrag()
  const drag = useDrag(xd)
  // Cmd/Ctrl+A over the 3D view picks every point of every section.
  const gl = useThree((st) => st.gl)
  const targetAll = useSelectAll(() => ({ refs: loft.sections.flatMap((_, s) => sectionRefs(loft, s)) }))
  useEffect(() => {
    const el = gl.domElement
    el.addEventListener('pointerenter', targetAll)
    return () => el.removeEventListener('pointerenter', targetAll)
  }, [gl, targetAll])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && useStore.getState().setLoftPicks([])
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <group>
      {loft.sections.map((_, s) => (
        <Line
          key={s}
          points={curves[s]}
          lineWidth={picks.some((r) => r.s === s) ? 3 : 2}
          color={picks.some((r) => r.s === s) ? '#c2410c' : '#44403c'}
          depthTest={false}
          transparent
          opacity={0.85}
          renderOrder={4}
          onPointerOver={() => (document.body.style.cursor = 'pointer')}
          onPointerOut={() => (document.body.style.cursor = '')}
          onClick={(e: ThreeEvent<MouseEvent>) => {
            e.stopPropagation()
            const { loftPicks, setLoftPicks } = useStore.getState()
            const all = sectionRefs(loft, s)
            setLoftPicks(e.shiftKey ? [...loftPicks.filter((r) => r.s !== s), ...all] : all, s)
          }}
        />
      ))}
      {loft.sections.flatMap((sec, s) =>
        sec.points.map((_, i) => {
          const ref = { s, i }
          const picked = picks.some((r) => sameRef(r, ref))
          const copy = !picked && linked.some((r) => sameRef(r, ref))
          return (
            <mesh
              key={`${s}:${i}`}
              position={T(displayPos(loft, ref))}
              renderOrder={5}
              // The click that follows must not also reach a section curve behind the point.
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => {
                e.stopPropagation()
                const refs = pickOnDown(ref, e.shiftKey)
                if (refs.some((r) => sameRef(r, ref))) drag.start(e, 'free', 2, refs, displayPos(loft, ref))
              }}
            >
              <sphereGeometry args={[picked ? 3.2 : 2.6, 14, 10]} />
              <meshBasicMaterial color={picked ? '#c2410c' : copy ? '#fdba74' : '#fafaf9'} depthTest={false} transparent />
            </mesh>
          )
        }),
      )}
      {picks.length > 0 && <Gumball at={drawnPivotOf(loft, picks)} onStart={(e, kind, axis) => drag.start(e, kind, axis, picks, drawnPivotOf(loft, picks))} />}
    </group>
  )
}

/** Turns pointer movement over the canvas into gumball transforms, by intersecting the view ray with a drag plane. */
function useDrag(xd: ReturnType<typeof useXformDrag>) {
  const { camera, gl, controls } = useThree()
  const group = useRef<THREE.Object3D | null>(null)
  const ray = (e: { clientX: number; clientY: number }, obj: THREE.Object3D | null) => {
    const r = gl.domElement.getBoundingClientRect()
    const rc = new THREE.Raycaster()
    rc.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera)
    // Into the editor's own frame (the vase may sit off the bed centre).
    const inv = obj ? new THREE.Matrix4().copy(obj.matrixWorld).invert() : new THREE.Matrix4()
    const o = rc.ray.origin.clone().applyMatrix4(inv)
    const d = rc.ray.direction.clone().transformDirection(inv)
    return { o: P(o), d: P(d) }
  }
  const hit = (o: Vec3, d: Vec3, c: Vec3, n: Vec3): Vec3 | null => {
    const den = dot(d, n)
    if (Math.abs(den) < 1e-6) return null
    const s = dot(sub(c, o), n) / den
    return [o[0] + d[0] * s, o[1] + d[1] * s, o[2] + d[2] * s]
  }
  return {
    start(e: ThreeEvent<PointerEvent>, kind: Kind, axis: Axis, refs: PointRef[], centre: Vec3) {
      group.current = e.eventObject.parent
      while (group.current && !group.current.userData.loftEditor) group.current = group.current.parent
      const a = AXES[axis]
      const { o, d } = ray(e.nativeEvent, group.current)
      // Axis moves and scales drag on the plane through the axis that faces the camera most.
      const n = kind === 'move' || kind === 'scale' ? norm(sub(d, scl(a, dot(d, a)))) : a
      const p0 = hit(o, d, centre, n)
      if (!p0) return
      xd.begin(refs)
      if (controls) (controls as unknown as { enabled: boolean }).enabled = false
      const onMove = (ev: PointerEvent) => {
        const { o, d } = ray(ev, group.current)
        const p = hit(o, d, centre, n)
        if (!p) return
        const v = sub(p, p0)
        let xf: LoftXform
        if (kind === 'move') xf = { move: scl(a, dot(v, a)) }
        else if (kind === 'plane' || kind === 'free') xf = { move: sub(v, scl(a, dot(v, a))) }
        else if (kind === 'rotate') {
          const v0 = sub(p0, centre)
          const v1 = sub(p, centre)
          xf = { rotate: { axis, rad: Math.atan2(dot(a, cross(v0, v1)), dot(v0, v1)) } }
        } else {
          const t0 = dot(sub(p0, centre), a)
          const t = dot(sub(p, centre), a)
          if (Math.abs(t0) < 1e-6) return
          // Gentler than t / t0 (the box sits close to the middle): three box-distances of drag add 100 %.
          const f = Math.max(1 + (t - t0) / (3 * Math.abs(t0)), 0.05)
          // Shift scales evenly on all three axes.
          xf = { scale: ev.shiftKey ? [f, f, f] : [axis === 0 ? f : 1, axis === 1 ? f : 1, axis === 2 ? f : 1] }
        }
        xd.update(xf)
      }
      const onUp = () => {
        xd.end()
        if (controls) (controls as unknown as { enabled: boolean }).enabled = true
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerup', onUp)
      }
      window.addEventListener('pointermove', onMove)
      window.addEventListener('pointerup', onUp)
    },
  }
}

/** Rhino-style gumball at `at` (print mm): kept the same size on screen. */
function Gumball({ at, onStart }: { at: Vec3; onStart: (e: ThreeEvent<PointerEvent>, kind: Kind, axis: Axis) => void }) {
  const ref = useRef<THREE.Group>(null)
  const { camera } = useThree()
  const pos = T(at)
  useFrame(() => {
    const g = ref.current
    if (!g) return
    const world = g.parent ? g.parent.localToWorld(pos.clone()) : pos
    g.scale.setScalar(camera.position.distanceTo(world) * 0.1)
  })
  const [hover, setHover] = useState<string | null>(null)
  const handle = (id: string, kind: Kind, axis: Axis) => ({
    onPointerDown: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation()
      onStart(e, kind, axis)
    },
    onClick: (e: ThreeEvent<MouseEvent>) => e.stopPropagation(),
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation()
      setHover(id)
      document.body.style.cursor = 'grab'
    },
    onPointerOut: () => {
      setHover(null)
      document.body.style.cursor = ''
    },
  })
  const mat = (axis: Axis, id: string, opacity = 1) => (
    <meshBasicMaterial color={hover === id ? '#facc15' : AXIS_COLOR[axis]} depthTest={false} transparent opacity={opacity} side={THREE.DoubleSide} />
  )
  const ghost = <meshBasicMaterial visible={false} />
  // Directions of print X, Y, Z in three.js, and the rotation taking +Y (cylinders) or +Z (tori) onto each.
  const dirs = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0)]
  const fromY = dirs.map((d) => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d))
  const fromZ = dirs.map((d) => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d))
  return (
    <group ref={ref} position={pos} renderOrder={10}>
      {([0, 1, 2] as Axis[]).map((a) => {
        const d = dirs[a]
        const [b, c] = ([0, 1, 2] as Axis[]).filter((x) => x !== a)
        const sq = dirs[b].clone().add(dirs[c]).multiplyScalar(0.32)
        return (
          <group key={a}>
            {/* Arrow: move along the axis */}
            <group {...handle(`m${a}`, 'move', a)}>
              <mesh position={d.clone().multiplyScalar(0.4)} quaternion={fromY[a]} renderOrder={10}>
                <cylinderGeometry args={[0.022, 0.022, 0.8, 8]} />
                {mat(a, `m${a}`)}
              </mesh>
              <mesh position={d.clone().multiplyScalar(0.9)} quaternion={fromY[a]} renderOrder={10}>
                <coneGeometry args={[0.07, 0.2, 14]} />
                {mat(a, `m${a}`)}
              </mesh>
              {/* Grab areas on either side of the scale box, so they never cover it */}
              <mesh position={d.clone().multiplyScalar(0.3)} quaternion={fromY[a]}>
                <cylinderGeometry args={[0.08, 0.08, 0.4, 6]} />
                {ghost}
              </mesh>
              <mesh position={d.clone().multiplyScalar(0.87)} quaternion={fromY[a]}>
                <cylinderGeometry args={[0.08, 0.08, 0.26, 6]} />
                {ghost}
              </mesh>
            </group>
            {/* Box: scale along the axis */}
            <group position={d.clone().multiplyScalar(0.62)} quaternion={fromY[a]} {...handle(`s${a}`, 'scale', a)}>
              <mesh renderOrder={11}>
                <boxGeometry args={[0.1, 0.1, 0.1]} />
                {mat(a, `s${a}`)}
              </mesh>
              <mesh>
                <boxGeometry args={[0.2, 0.2, 0.2]} />
                {ghost}
              </mesh>
            </group>
            {/* Square: move in the plane across this axis */}
            <mesh position={sq} quaternion={fromZ[a]} renderOrder={10} {...handle(`p${a}`, 'plane', a)}>
              <planeGeometry args={[0.16, 0.16]} />
              {mat(a, `p${a}`, 0.55)}
            </mesh>
            {/* Arc: rotate about the axis, in the quadrant between the other two */}
            <group quaternion={fromZ[a]}>
              <ArcHandle axis={a} id={`r${a}`} quadrant={dirs[b].clone().add(dirs[c]).normalize()} rot={fromZ[a]} handle={handle} mat={mat} />
            </group>
          </group>
        )
      })}
      <mesh renderOrder={12}>
        <sphereGeometry args={[0.045, 12, 8]} />
        <meshBasicMaterial color="#fafaf9" depthTest={false} />
      </mesh>
    </group>
  )
}

/** A quarter-circle rotation handle about one axis, turned to sit between the other two axes. */
function ArcHandle({
  axis,
  id,
  quadrant,
  rot,
  handle,
  mat,
}: {
  axis: Axis
  id: string
  quadrant: THREE.Vector3
  rot: THREE.Quaternion
  handle: (id: string, kind: Kind, axis: Axis) => object
  mat: (axis: Axis, id: string, opacity?: number) => React.ReactNode
}) {
  // In the torus's own frame (normal +Z), turn the arc so its middle points along the quadrant direction.
  const local = quadrant.clone().applyQuaternion(rot.clone().invert())
  const start = Math.atan2(local.y, local.x) - Math.PI / 4
  return (
    <group rotation={[0, 0, start]} {...handle(id, 'rotate', axis)}>
      <mesh renderOrder={10}>
        <torusGeometry args={[0.72, 0.018, 6, 32, Math.PI / 2]} />
        {mat(axis, id)}
      </mesh>
      <mesh>
        <torusGeometry args={[0.72, 0.07, 6, 16, Math.PI / 2]} />
        <meshBasicMaterial visible={false} />
      </mesh>
    </group>
  )
}
