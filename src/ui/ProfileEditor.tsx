import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import { buildProfile } from '../core/profile'
import type { Surface } from '../core/surface'
import { getPrinter } from '../core/printers'
import { attractorFactor, gradientWeight, textureMaxOffset } from '../core/textures'
import type { Attractor } from '../core/types'
import { ATTRACTOR_COLORS } from './AttractorsPanel'
import { useStore } from '../state/store'

function niceStep(range: number, target = 8) {
  const raw = range / target
  const pow = 10 ** Math.floor(Math.log10(raw))
  const n = raw / pow
  return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * pow
}

interface Box {
  x: number
  y: number
  w: number
  h: number
}

export function ProfileEditor({ surface }: { surface: Surface }) {
  const design = useStore((s) => s.project.design)
  const selected = useStore((s) => s.selected)
  const selectedAttractor = useStore((s) => s.selectedAttractor)
  const { movePoint, setSelected, addPoint, deletePoint, updateAttractor, removeAttractor, setSelectedAttractor } = useStore.getState()
  const attractors = design.texture.attractors
  const texOn = design.texture.type !== 'none'
  const meshMode = design.source === 'mesh' && !!design.mesh
  const pts = meshMode ? [] : design.points
  const printer = getPrinter(design.printerId)
  const profileLut = useMemo(() => buildProfile(design.points), [design.points])
  // In mesh mode the drawn curve is the imported model's silhouette (read-only).
  const lut = useMemo(() => {
    if (!meshMode) return profileLut
    const Hm = design.mesh!.height
    const curve: [number, number][] = []
    let maxR = 0
    for (let i = 0; i <= 400; i++) {
      const z = (Hm * i) / 400
      const r = surface.silhouette(z)
      maxR = Math.max(maxR, r)
      curve.push([r, z])
    }
    return { ...profileLut, curve, height: Hm, maxR }
  }, [meshMode, profileLut, design.mesh, surface])
  const amp = textureMaxOffset(design.texture)

  const svgRef = useRef<SVGSVGElement>(null)
  const [size, setSize] = useState({ w: 800, h: 600 })
  const [drag, setDrag] = useState<number | null>(null)
  /** Attractor being dragged: one end, or the whole thing (from where the drag started). */
  const [attDrag, setAttDrag] = useState<{ id: string; part: 'p1' | 'p2' | 'all'; from?: { x: number; z: number; a: Attractor } } | null>(null)
  const frozen = useRef<Box | null>(null)

  useEffect(() => {
    const el = svgRef.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Delete key removes the selected point.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedAttractor !== null) {
        e.preventDefault()
        removeAttractor(selectedAttractor)
        return
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selected !== null && !meshMode) {
        e.preventDefault()
        deletePoint(selected)
      }
      if (e.key === 'Escape') {
        setSelected(null)
        setSelectedAttractor(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selected, selectedAttractor, deletePoint, removeAttractor, setSelected, setSelectedAttractor, meshMode])

  // Leave room for the printed (shrinkage-scaled) ghost.
  const sc = surface.scale
  // ...and for every attractor handle, so none is out of reach.
  const attZ = attractors.flatMap((a) => (a.kind === 'plane' ? [a.z, a.z2] : [a.z]))
  const attX = attractors.flatMap((a) => (a.kind === 'plane' ? [Math.abs(a.x), Math.abs(a.x2)] : [Math.abs(a.x)]))
  const H = Math.max(lut.height * sc, ...pts.map((p) => p.z), ...attZ, 10)
  const R = Math.max(Math.max(lut.maxR * sc, ...pts.map((p) => p.r), 10) + amp * sc, ...attX)
  const liveBox: Box = useMemo(() => {
    const pad = Math.max(H, R * 2) * 0.1
    const w = (R + pad) * 2
    const h = H + pad * 2
    // Fit the container aspect so stroke and handle sizes stay consistent.
    const aspect = size.w / Math.max(size.h, 1)
    const bw = Math.max(w, h * aspect)
    const bh = Math.max(h, w / aspect)
    return { x: -bw / 2, y: -H - pad - (bh - h) / 2, w: bw, h: bh }
  }, [H, R, size.w, size.h])
  const box = (drag !== null || attDrag !== null) && frozen.current ? frozen.current : liveBox
  const upp = box.w / Math.max(size.w, 1) // svg units per pixel

  const toLocal = (e: { clientX: number; clientY: number }) => {
    const svg = svgRef.current!
    const pt = svg.createSVGPoint()
    pt.x = e.clientX
    pt.y = e.clientY
    const p = pt.matrixTransform(svg.getScreenCTM()!.inverse())
    return { r: Math.abs(p.x), z: -p.y, x: p.x }
  }
  const round1 = (v: number) => Math.round(v * 10) / 10

  const step = niceStep(Math.max(box.w, box.h) / 1.2)
  const grid: ReactElement[] = []
  for (let v = Math.ceil(box.x / step) * step; v <= box.x + box.w; v += step)
    grid.push(<line key={`x${v}`} x1={v} x2={v} y1={box.y} y2={box.y + box.h} className="stroke-line" vectorEffect="non-scaling-stroke" />)
  for (let v = Math.ceil(box.y / step) * step; v <= box.y + box.h; v += step)
    grid.push(<line key={`y${v}`} x1={box.x} x2={box.x + box.w} y1={v} y2={v} className="stroke-line" vectorEffect="non-scaling-stroke" />)
  const labels: ReactElement[] = []
  const fs = 11 * upp
  for (let z = 0; z <= box.y * -1; z += step)
    labels.push(<text key={`lz${z}`} x={box.x + 6 * upp} y={-z - 3 * upp} fontSize={fs} className="fill-muted">{z}</text>)
  for (let r = step; r <= box.x + box.w; r += step)
    labels.push(<text key={`lr${r}`} x={r + 3 * upp} y={14 * upp} fontSize={fs} className="fill-muted">{r}</text>)

  const curvePath = (sign: number, offset = 0) =>
    lut.curve.map(([r, z], i) => `${i ? 'L' : 'M'}${sign * Math.max(r + offset, 0)},${-z}`).join(' ')

  // Textured envelope band (right side).
  const band = useMemo(() => {
    if (amp <= 0) return ''
    // Right side of the view = angle 0: show the texture's reach after the Z gradient and attractors.
    const t = design.texture
    const out = lut.curve.map(([r, z]) => `${r + amp * gradientWeight(t, z, lut.height) * attractorFactor(t, 0, z, r)},${-z}`)
    const inn = [...lut.curve].reverse().map(([r, z]) => `${Math.max(r - amp, 0)},${-z}`)
    return `M${out.join(' L')} L${inn.join(' L')} Z`
  }, [lut, amp, design.texture])

  const pr = printer.diameter / 2
  // Oversized base outline (design size): widest point over the base and first wall laps, plus the trim margin.
  const print = useStore((st) => st.project.print)
  const baseR = useMemo(() => {
    // Fitted bases follow the profile itself; only the oversized slab needs its own outline.
    if (print.baseLayers <= 0 || print.baseMode !== 'oversized') return 0
    const zTop = ((print.baseLayers + 3) * print.layerHeight) / surface.scale
    let m = 0
    for (let i = 0; i < lut.curve.length; i++) if (lut.curve[i][1] <= zTop) m = Math.max(m, lut.curve[i][0])
    return m + amp + print.baseMargin / surface.scale
  }, [print.baseLayers, print.layerHeight, print.baseMode, print.baseMargin, lut, amp, surface.scale])
  // Printed size: the fired shape scaled up by the shrinkage compensation.
  const printedGhost = useMemo(() => {
    if (sc <= 1.0001) return ''
    const right = lut.curve.map(([r, z]) => `${(r + amp) * sc},${-z * sc}`)
    const left = [...lut.curve].reverse().map(([r, z]) => `${-(r + amp) * sc},${-z * sc}`)
    return `M${right.join(' L')} L${left.join(' L')}`
  }, [lut, amp, sc])
  const silhouette = useMemo(() => {
    const right = lut.curve.map(([r, z]) => `${r},${-z}`)
    const left = [...lut.curve].reverse().map(([r, z]) => `${-r},${-z}`)
    return `M${right.join(' L')} L${left.join(' L')} Z`
  }, [lut])

  return (
    <div className="relative h-full w-full">
      <svg
        ref={svgRef}
        className="h-full w-full touch-none select-none"
        viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
        preserveAspectRatio="xMidYMid meet"
        onDoubleClick={(e) => {
          const p = toLocal(e)
          if (p.z > 0 && !meshMode) addPoint(p)
        }}
        onPointerDown={(e) => {
          if (e.target === svgRef.current) {
            setSelected(null)
            setSelectedAttractor(null)
          }
        }}
        onPointerMove={(e) => {
          if (attDrag) {
            const p = toLocal(e)
            const x = round1(p.x)
            const z = round1(p.z)
            if (attDrag.part === 'p1') updateAttractor(attDrag.id, { x, z })
            else if (attDrag.part === 'p2') updateAttractor(attDrag.id, { x2: x, z2: z })
            else if (attDrag.from) {
              const { a } = attDrag.from
              const dx = x - attDrag.from.x
              const dz = z - attDrag.from.z
              updateAttractor(attDrag.id, { x: round1(a.x + dx), z: round1(a.z + dz), x2: round1(a.x2 + dx), z2: round1(a.z2 + dz) })
            }
            return
          }
          if (drag === null) return
          const p = toLocal(e)
          movePoint(drag, { r: p.r, z: p.z })
        }}
        onPointerUp={() => {
          setDrag(null)
          setAttDrag(null)
          frozen.current = null
        }}
      >
        <g pointerEvents="none">
          {grid}
          {labels}
          {/* axis + bed */}
          <line x1={0} x2={0} y1={box.y} y2={box.y + box.h} className="stroke-muted" strokeDasharray="6 4" strokeWidth={1} vectorEffect="non-scaling-stroke" opacity={0.6} />
          <line x1={box.x} x2={box.x + box.w} y1={0} y2={0} className="stroke-muted" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
          {/* printer limits */}
          {pr < box.x + box.w && (
            <>
              <line x1={pr} x2={pr} y1={0} y2={box.y} className="stroke-danger" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" opacity={0.6} />
              <line x1={-pr} x2={-pr} y1={0} y2={box.y} className="stroke-danger" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" opacity={0.6} />
            </>
          )}
          {printer.height < -box.y && (
            <line x1={-pr} x2={pr} y1={-printer.height} y2={-printer.height} className="stroke-danger" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" opacity={0.6} />
          )}
          {printedGhost && (
            <path d={printedGhost} fill="none" className="stroke-muted" strokeWidth={1.25} strokeDasharray="5 4" vectorEffect="non-scaling-stroke" opacity={0.55} />
          )}
          {/* vase silhouette */}
          <path d={silhouette} className="fill-accent-soft" stroke="none" />
          {band && <path d={band} className="fill-accent" opacity={0.15} />}
          <path d={curvePath(-1)} fill="none" className="stroke-muted" strokeWidth={1.5} vectorEffect="non-scaling-stroke" opacity={0.7} />
          <path d={curvePath(1)} fill="none" className="stroke-accent" strokeWidth={2.5} vectorEffect="non-scaling-stroke" />
          {baseR > 0 && (
            <line x1={-baseR} x2={baseR} y1={0} y2={0} className="stroke-accent" strokeWidth={5} strokeDasharray="10 6" vectorEffect="non-scaling-stroke" opacity={0.55} />
          )}
          {/* control polygon */}
          <polyline points={pts.map((p) => `${p.r},${-p.z}`).join(' ')} fill="none" className="stroke-muted" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
        </g>
        {pts.map((p, i) => {
          const isSel = selected === i
          return (
            <g key={i}>
              <circle
                cx={p.r}
                cy={-p.z}
                r={14 * upp}
                fill="transparent"
                className="cursor-grab active:cursor-grabbing"
                onPointerDown={(e) => {
                  e.stopPropagation()
                  ;(e.target as Element).setPointerCapture?.(e.pointerId)
                  frozen.current = liveBox
                  setDrag(i)
                  setSelected(i)
                }}
                onDoubleClick={(e) => e.stopPropagation()}
              />
              <circle
                cx={p.r}
                cy={-p.z}
                r={(isSel ? 7 : 5.5) * upp}
                pointerEvents="none"
                className={isSel ? 'fill-accent stroke-panel' : 'fill-panel stroke-accent'}
                strokeWidth={2}
                vectorEffect="non-scaling-stroke"
              />
              {isSel && (
                <text x={p.r + 12 * upp} y={-p.z - 10 * upp} fontSize={fs} className="fill-fg font-medium" pointerEvents="none">
                  R {p.r.toFixed(1)} · Z {p.z.toFixed(1)}
                </text>
              )}
            </g>
          )
        })}
        {attractors.map((a, i) => (
          <AttractorShape
            key={a.id}
            a={a}
            index={i}
            box={box}
            upp={upp}
            fs={fs}
            selected={a.id === selectedAttractor}
            dim={!texOn}
            onGrab={(part, e) => {
              e.stopPropagation()
              ;(e.target as Element).setPointerCapture?.(e.pointerId)
              frozen.current = liveBox
              const p = toLocal(e)
              setAttDrag({ id: a.id, part, from: { x: round1(p.x), z: round1(p.z), a } })
              setSelectedAttractor(a.id)
            }}
          />
        ))}
      </svg>
      {design.source === 'section' && design.section && <SectionInset radii={design.section.radii} name={design.section.name} />}
      {meshMode && (
        <div className="pointer-events-none absolute left-4 top-4 rounded-lg border border-line bg-panel/90 px-3 py-1.5 text-[11px] backdrop-blur">
          <span className="mr-2 rounded-full bg-accent-soft px-1.5 py-px font-semibold uppercase tracking-wide text-accent">Imported</span>
          <span className="text-muted">{design.mesh!.name} — silhouette (read-only)</span>
        </div>
      )}
      {printedGhost && <ShrinkLegend shrinkage={design.shrinkage} offset={meshMode} />}
      <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full border border-line bg-panel/90 px-3 py-1 text-[11px] text-muted shadow-sm backdrop-blur">
        {meshMode
          ? 'Imported mesh — remove it in the Start tab to edit the profile'
          : design.source === 'section'
            ? 'Guide curve: sets the section’s widest radius at each height · Drag · Double-click to add'
            : 'Drag points · Double-click to add · Delete to remove · Sizes are fired size (mm)'}
      </div>
    </div>
  )
}

function SectionInset({ radii, name }: { radii: number[]; name: string }) {
  const d = radii
    .map((r, i) => {
      const a = (i / radii.length) * Math.PI * 2
      return `${i ? 'L' : 'M'}${(r * Math.cos(a)).toFixed(4)},${(-r * Math.sin(a)).toFixed(4)}`
    })
    .join(' ')
  return (
    <div className="pointer-events-none absolute bottom-14 left-4 w-40 rounded-xl border border-line bg-panel/90 p-2.5 shadow-sm backdrop-blur">
      <div className="mb-1 flex items-center justify-between text-[11px]">
        <span className="font-semibold">Section (top view)</span>
      </div>
      <svg viewBox="-1.15 -1.15 2.3 2.3" className="aspect-square w-full">
        <line x1={-1.1} x2={1.1} y1={0} y2={0} className="stroke-line" strokeWidth={0.01} />
        <line y1={-1.1} y2={1.1} x1={0} x2={0} className="stroke-line" strokeWidth={0.01} />
        <circle r={1} fill="none" className="stroke-muted" strokeWidth={0.008} strokeDasharray="0.04 0.04" />
        <path d={d + ' Z'} className="fill-accent-soft stroke-accent" strokeWidth={0.03} />
      </svg>
      <div className="mt-1 truncate text-[10px] text-muted">{name}</div>
    </div>
  )
}

/** Legend for the fired shape and its faint printed-size ghost. */
export function ShrinkLegend({ shrinkage, offset }: { shrinkage: number; offset?: boolean }) {
  return (
    <div className={`pointer-events-none absolute left-4 ${offset ? 'top-14' : 'top-4'} flex gap-3 rounded-lg border border-line bg-panel/90 px-3 py-1.5 text-[11px] text-muted backdrop-blur`}>
      <span className="flex items-center gap-1.5">
        <i className="inline-block h-2 w-3 rounded-sm bg-accent" /> Fired size
      </span>
      <span className="flex items-center gap-1.5">
        <i className="inline-block h-0 w-3 border-t border-dashed border-muted" /> Printed (+{(100 / (100 - shrinkage) * 100 - 100).toFixed(0)}%)
      </span>
    </div>
  )
}

/** One texture attractor in the Profile view: a point with its reach, or a plane's line with its band. */
function AttractorShape({
  a,
  index,
  box,
  upp,
  fs,
  selected,
  dim,
  onGrab,
}: {
  a: Attractor
  index: number
  box: Box
  upp: number
  fs: number
  selected: boolean
  dim: boolean
  onGrab: (part: 'p1' | 'p2' | 'all', e: React.PointerEvent) => void
}) {
  const color = ATTRACTOR_COLORS[a.effect]
  // Attractors turned away from the view are drawn where they sit in their own plane, but fainter.
  const off = Math.abs(((a.angle % 360) + 360) % 360) > 0.5
  const op = (dim ? 0.35 : 1) * (off ? 0.55 : 1)
  const label = `${a.kind === 'point' ? 'Point' : 'Plane'} ${index + 1}${off ? ` @ ${Math.round(a.angle)}°` : ''}`
  const handle = (x: number, z: number, part: 'p1' | 'p2' | 'all') => (
    <g key={part}>
      <rect
        x={x - 6 * upp}
        y={-z - 6 * upp}
        width={12 * upp}
        height={12 * upp}
        transform={`rotate(45 ${x} ${-z})`}
        fill={selected ? color : 'var(--panel)'}
        stroke={color}
        strokeWidth={2}
        vectorEffect="non-scaling-stroke"
        pointerEvents="none"
      />
      <circle cx={x} cy={-z} r={14 * upp} fill="transparent" className="cursor-grab active:cursor-grabbing" onPointerDown={(e) => onGrab(part, e)} onDoubleClick={(e) => e.stopPropagation()} />
    </g>
  )

  if (a.kind === 'point') {
    return (
      <g opacity={op}>
        <circle cx={a.x} cy={-a.z} r={a.radius} fill={color} fillOpacity={0.08} stroke={color} strokeDasharray="4 4" vectorEffect="non-scaling-stroke" pointerEvents="none" />
        {handle(a.x, a.z, 'p1')}
        {selected && (
          <text x={a.x + 12 * upp} y={-a.z - 10 * upp} fontSize={fs} fill={color} className="font-medium" pointerEvents="none">
            {label}
          </text>
        )}
      </g>
    )
  }

  // Plane: the drawn line extended across the view, with a band at ± reach.
  let dx = a.x2 - a.x
  let dz = a.z2 - a.z
  const len = Math.hypot(dx, dz)
  if (len < 1e-6) (dx = 1), (dz = 0)
  else (dx /= len), (dz /= len)
  const L = Math.hypot(box.w, box.h) * 2
  const nx = -dz * a.radius
  const nz = dx * a.radius
  const seg = (ox: number, oz: number) => ({ x1: a.x + ox - dx * L, y1: -(a.z + oz - dz * L), x2: a.x + ox + dx * L, y2: -(a.z + oz + dz * L) })
  const c = seg(0, 0)
  const up = seg(nx, nz)
  const dn = seg(-nx, -nz)
  return (
    <g opacity={op}>
      <polygon points={`${up.x1},${up.y1} ${up.x2},${up.y2} ${dn.x2},${dn.y2} ${dn.x1},${dn.y1}`} fill={color} fillOpacity={0.07} pointerEvents="none" />
      <line {...up} stroke={color} strokeDasharray="4 4" vectorEffect="non-scaling-stroke" pointerEvents="none" />
      <line {...dn} stroke={color} strokeDasharray="4 4" vectorEffect="non-scaling-stroke" pointerEvents="none" />
      <line {...c} stroke={color} strokeWidth={selected ? 2 : 1.25} vectorEffect="non-scaling-stroke" pointerEvents="none" />
      {/* Grab the line between the handles to move the whole plane. */}
      <line x1={a.x} y1={-a.z} x2={a.x2} y2={-a.z2} stroke="transparent" strokeWidth={16 * upp} className="cursor-move" onPointerDown={(e) => onGrab('all', e)} onDoubleClick={(e) => e.stopPropagation()} />
      {handle(a.x, a.z, 'p1')}
      {handle(a.x2, a.z2, 'p2')}
      {selected && (
        <text x={a.x2 + 12 * upp} y={-a.z2 - 10 * upp} fontSize={fs} fill={color} className="font-medium" pointerEvents="none">
          {label}
        </text>
      )}
    </g>
  )
}
