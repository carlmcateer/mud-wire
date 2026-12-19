import { useEffect, useMemo, useState } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { nozzleClearance, type CollisionArea } from '../core/collision'
import type { Toolpath } from '../core/toolpath'
import type { PrintSettings } from '../core/types'
import type { usePlayback } from './Playback'

/** The nozzle as a solid of revolution (three.js Y up, tip at the origin): bore, tip, cone and a stub of the body. */
function useNozzleGeometry(print: PrintSettings) {
  const { nozzle, tipDiameter, tipLength, coneAngle, bodyDiameter } = print
  const geometry = useMemo(() => {
    const n = nozzleClearance({ nozzle, tipDiameter, tipLength, coneAngle, bodyDiameter })
    const pts = [
      new THREE.Vector2(n.bore, 0),
      new THREE.Vector2(n.tip, 0),
      new THREE.Vector2(n.tip, tipLength),
      new THREE.Vector2(n.body, n.top),
      new THREE.Vector2(n.body, n.top + 25),
      new THREE.Vector2(0.01, n.top + 25),
    ]
    return new THREE.LatheGeometry(pts, 48)
  }, [nozzle, tipDiameter, tipLength, coneAngle, bodyDiameter])
  useEffect(() => () => geometry.dispose(), [geometry])
  return geometry
}

/** The playback nozzle, to scale, at a point (three.js coordinates); red when it hits clay there. */
export function NozzleMesh({ print, at, hit, dark }: { print: PrintSettings; at: [number, number, number]; hit: boolean; dark: boolean }) {
  const geometry = useNozzleGeometry(print)
  return (
    <mesh position={at} geometry={geometry}>
      <meshStandardMaterial color={hit ? '#ef4444' : dark ? '#e4e4e7' : '#3f3f46'} metalness={0.4} roughness={0.4} side={THREE.DoubleSide} transparent opacity={0.85} />
    </mesh>
  )
}

/** Recentres the camera on a point, looking at it from outside the vase at the given angle. */
export function FocusOn({ target, angle, nonce }: { target: [number, number, number] | null; angle: number; nonce: number }) {
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update: () => void } | null
  const camera = useThree((s) => s.camera)
  useEffect(() => {
    if (!target || !controls) return
    const a = (angle * Math.PI) / 180
    const dist = 260
    const t = new THREE.Vector3(...target)
    controls.target.copy(t)
    camera.position.set(t.x + Math.cos(a) * dist * 0.85, t.y + dist * 0.4, t.z - Math.sin(a) * dist * 0.85)
    controls.update()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonce])
  return null
}

/** Jumping to a collision area: stops the playback at its deepest move and asks FocusOn to face it. */
export function useCollisionJump(tp: Toolpath, pb: ReturnType<typeof usePlayback>) {
  const [focus, setFocus] = useState<{ target: [number, number, number]; angle: number; index: number; nonce: number } | null>(null)
  // A new toolpath has new areas: drop the selection.
  useEffect(() => setFocus(null), [tp])
  const jump = (a: CollisionArea, index: number) => {
    pb.setPlaying(false)
    pb.setFrac(Math.min(tp.time[a.at] / Math.max(pb.total, 1e-9), 0.999999))
    const p = tp.pos
    setFocus((f) => ({ target: [p[a.at * 3], p[a.at * 3 + 2], -p[a.at * 3 + 1]], angle: a.angle, index, nonce: (f?.nonce ?? 0) + 1 }))
  }
  return { focus, jump }
}
