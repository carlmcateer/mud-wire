import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { useMemo, type ReactNode } from 'react'
import * as THREE from 'three'
import { useResolvedTheme } from './theme'

/** Shared 3D stage: Z-up print space is mapped to three.js Y-up (x, z, -y). */
export function Scene({
  children,
  height,
  radius,
  bedRadius,
  fitKey,
  onPointerMissed,
}: {
  /** A click that hits nothing (e.g. to clear a selection). */
  onPointerMissed?: (e: MouseEvent) => void
  /** Changing this re-frames the camera (e.g. a new import). */
  fitKey?: string
  children: ReactNode
  height: number
  radius: number
  bedRadius: number
}) {
  const dark = useResolvedTheme() === 'dark'
  const dist = Math.max(height, radius * 2.2, 60) * 2.1
  return (
    <Canvas
      key={fitKey}
      dpr={[1, 2]}
      camera={{ position: [dist * 0.75, height * 0.75 + dist * 0.35, dist * 0.75], fov: 35, near: 1, far: 20000 }}
      gl={{ antialias: true }}
      onPointerMissed={onPointerMissed}
    >
      <color attach="background" args={[dark ? '#0e0e10' : '#f5f4f1']} />
      <hemisphereLight args={[dark ? '#ffffff' : '#ffffff', dark ? '#202024' : '#d6d3d1', dark ? 1.4 : 1.6]} />
      <directionalLight position={[300, 600, 400]} intensity={dark ? 1.6 : 1.4} />
      <directionalLight position={[-400, 200, -300]} intensity={0.5} />
      <Bed radius={bedRadius} dark={dark} />
      {children}
      <OrbitControls makeDefault target={[0, height / 2, 0]} enableDamping dampingFactor={0.12} />
    </Canvas>
  )
}

function Bed({ radius, dark }: { radius: number; dark: boolean }) {
  const ring = useMemo(() => {
    const pts: THREE.Vector3[] = []
    for (let i = 0; i <= 128; i++) {
      const a = (i / 128) * Math.PI * 2
      pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius))
    }
    return new THREE.BufferGeometry().setFromPoints(pts)
  }, [radius])
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.5, 0]}>
        <circleGeometry args={[radius, 96]} />
        <meshStandardMaterial color={dark ? '#1b1b1f' : '#e7e4df'} roughness={1} />
      </mesh>
      <lineLoop geometry={ring}>
        <lineBasicMaterial color={dark ? '#3f3f46' : '#c4bfb8'} />
      </lineLoop>
      <gridHelper args={[radius * 2, Math.round((radius * 2) / 50), dark ? '#2b2b30' : '#d6d3d1', dark ? '#2b2b30' : '#d6d3d1']} position={[0, -0.3, 0]} />
    </group>
  )
}
