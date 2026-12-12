import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { Plus, RotateCcw, Trash2 } from 'lucide-react'
import { baseShape, buildLoftField, customOf, linkedPoints, sliceAngle, symDelete, symInsert, symMove, degreeFor, insertPoint, isFlat, resetHeights, resetShape, LOFT_LIMITS, polarSection, sampleClosed, sectionAfter, toolOffset } from '../core/loft'
import type { LoftData, LoftSection } from '../core/types'
import { useStore } from '../state/store'

/**
 * The Profile view for a non-planar loft: a side view of the sections (pick one, drag it up or down), the picked
 * section from above (drag its control points), and its Z offsets unrolled round 0–360° (drag points up or down).
 * Everything is in design (fired) mm.
 */
export function SectionsEditor({ loft }: { loft: LoftData }) {
  const sel = Math.min(useStore((s) => s.loftSel), loft.sections.length - 1)
  const { setLoft, setLoftSel, updateSection, setLoftPoint } = useStore.getState()
  const sec = loft.sections[sel]
  const canAdd = loft.sections.length < LOFT_LIMITS.maxSections
  const canRemove = sel > 0 && loft.sections.length > LOFT_LIMITS.minSections
  return (
    <div className="flex h-full w-full flex-col gap-2 p-2 md:flex-row">
      <Panel
        className="min-h-[220px] md:w-[42%]"
        title="Side view"
        hint="Click a section to pick it; drag it up or down."
        actions={
          <>
            <IconButton
              title="Add a section above the picked one"
              disabled={!canAdd}
              onClick={() => {
                const sections = [...loft.sections]
                sections.splice(sel + 1, 0, sectionAfter(loft, sel))
                setLoft({ ...loft, sections })
                setLoftSel(sel + 1)
              }}
            >
              <Plus size={14} />
            </IconButton>
            <IconButton
              title={sel === 0 ? 'The bottom section stays' : 'Remove the picked section'}
              disabled={!canRemove}
              onClick={() => {
                setLoft({ ...loft, sections: loft.sections.filter((_, i) => i !== sel) })
                setLoftSel(Math.max(0, sel - 1))
              }}
            >
              <Trash2 size={14} />
            </IconButton>
          </>
        }
      >
        {(w, h) => <SideView loft={loft} sel={sel} w={w} h={h} />}
      </Panel>
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        <Panel
          className="min-h-[220px] flex-[3]"
          title={`Section ${sel + 1} from above`}
          hint="Drag points · double-click to add · Delete removes."
          corner={
            <ResetButton
              label="Reset shape"
              title={`Put the points back on the ${baseShape(sec).kind} this section was made from`}
              disabled={sec.shape.kind !== 'custom'}
              onClick={() => {
                updateSection(sel, resetShape(sec, loft.continuity))
                setLoftPoint(null)
              }}
            />
          }
        >
          {(w, h) => <PlanView loft={loft} sel={sel} w={w} h={h} />}
        </Panel>
        <Panel
          className="min-h-[150px] flex-[2]"
          title={`Section ${sel + 1}: height offsets round the vase`}
          hint={sel === 0 ? 'The bottom section stays flat on the bed.' : 'Drag points up or down. Dashed: tilt + wave.'}
          actions={
            <ResetButton
              label="Reset heights"
              title="Flatten this section: no dragged offsets, tilt or wave"
              disabled={sel === 0 || isFlat(sec)}
              onClick={() => updateSection(sel, resetHeights(sec))}
            />
          }
        >
          {(w, h) => <StripView loft={loft} sel={sel} w={w} h={h} />}
        </Panel>
      </div>
    </div>
  )
}

function ResetButton({ label, title, disabled, onClick }: { label: string; title: string; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={onClick}
      className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] text-muted hover:bg-panel-2 hover:text-fg disabled:opacity-35 disabled:hover:bg-transparent"
    >
      <RotateCcw size={13} /> {label}
    </button>
  )
}

function IconButton({ title, disabled, onClick, children }: { title: string; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
      className="rounded-md p-1 text-muted hover:bg-panel-2 hover:text-fg disabled:opacity-35 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  )
}

function Panel({
  title,
  hint,
  actions,
  corner,
  className,
  children,
}: {
  title: string
  hint: string
  actions?: ReactNode
  /** Shown over the drawing's bottom-left corner (clear of the stats card at the top right of the view). */
  corner?: ReactNode
  className?: string
  children: (w: number, h: number) => ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  useEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  return (
    <div className={`flex min-h-0 flex-col rounded-lg border border-line bg-panel ${className ?? ''}`}>
      <div className="flex items-center gap-2 border-b border-line px-2.5 py-1.5">
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold">{title}</div>
          <div className="truncate text-[11px] text-muted">{hint}</div>
        </div>
        {actions}
      </div>
      <div ref={ref} className="relative min-h-0 flex-1">
        {size.w > 0 && size.h > 0 && children(size.w, size.h)}
        {corner && <div className="absolute bottom-1.5 left-1.5 rounded-md bg-panel/90">{corner}</div>}
      </div>
    </div>
  )
}

/** Uniform fit of a model box into w × h pixels (y up). */
function fit(x0: number, x1: number, y0: number, y1: number, w: number, h: number, pad = 18) {
  const s = Math.min((w - 2 * pad) / Math.max(x1 - x0, 1e-6), (h - 2 * pad) / Math.max(y1 - y0, 1e-6))
  const cx = (x0 + x1) / 2
  const cy = (y0 + y1) / 2
  return {
    s,
    px: (x: number) => w / 2 + (x - cx) * s,
    py: (y: number) => h / 2 - (y - cy) * s,
    mx: (px: number) => cx + (px - w / 2) / s,
    my: (py: number) => cy - (py - h / 2) / s,
  }
}

function localXY(e: RPointerEvent | React.MouseEvent, el: Element): [number, number] {
  const r = el.getBoundingClientRect()
  return [e.clientX - r.left, e.clientY - r.top]
}

const poly = (pts: [number, number][], close = false) => (pts.length ? `M${pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' L')}${close ? ' Z' : ''}` : '')

/** Section curve in 3D (x, y, absolute z), design mm. */
function sectionCurve(sec: LoftSection, degree: number, samples = 240): [number, number, number][] {
  return sampleClosed(sec.points, degree, samples).map(([x, y, dz]) => [x, y, sec.z + dz + toolOffset(sec, x, y)])
}

// --- Side view -------------------------------------------------------------------------------------------------------

function SideView({ loft, sel, w, h }: { loft: LoftData; sel: number; w: number; h: number }) {
  const { updateSection, setLoftSel } = useStore.getState()
  const deg = degreeFor(loft.continuity)
  const F = useMemo(() => buildLoftField(loft, 1), [loft])
  const svg = useRef<SVGSVGElement>(null)
  const [drag, setDrag] = useState<number | null>(null)
  const R = F.maxR * 1.15
  const m = fit(-R, R, -F.maxTop * 0.04, F.maxTop * 1.06, w, h)
  const outline = (() => {
    const right: [number, number][] = []
    const left: [number, number][] = []
    for (let j = 0; j <= 120; j++) {
      const t = j / 120
      right.push([m.px(F.rAt(0, t)), m.py(F.zAt(0, t))])
      left.push([m.px(-F.rAt(Math.PI, t)), m.py(F.zAt(Math.PI, t))])
    }
    return poly([...right, ...left.reverse()], true)
  })()
  const curves = loft.sections.map((sec) => poly(sectionCurve(sec, deg).map(([x, , z]) => [m.px(x), m.py(z)]), true))
  return (
    <svg
      ref={svg}
      width={w}
      height={h}
      className="absolute inset-0 touch-none select-none"
      onPointerMove={(e) => {
        if (drag === null) return
        const [, py] = localXY(e, svg.current!)
        const lo = loft.sections[drag - 1].z + LOFT_LIMITS.minGap
        const next = loft.sections[drag + 1]
        const hi = next ? next.z - LOFT_LIMITS.minGap : 5000
        updateSection(drag, { z: Math.round(Math.min(Math.max(m.my(py), lo), hi)) })
      }}
      onPointerUp={() => setDrag(null)}
    >
      <line x1={0} x2={w} y1={m.py(0)} y2={m.py(0)} className="stroke-muted" strokeWidth={1.5} />
      <line x1={m.px(0)} x2={m.px(0)} y1={0} y2={h} className="stroke-muted" strokeDasharray="6 4" opacity={0.5} />
      <path d={outline} className="fill-accent-soft stroke-accent" strokeWidth={1.5} strokeOpacity={0.5} />
      {loft.sections.map((sec, i) => (
        <g key={i}>
          <path d={curves[i]} fill="none" className={i === sel ? 'stroke-accent' : 'stroke-muted'} strokeWidth={i === sel ? 2.25 : 1.25} />
          <text x={8} y={m.py(sec.z) - 4} fontSize={10} className={i === sel ? 'fill-accent font-semibold' : 'fill-muted'}>
            {i + 1} · {Math.round(sec.z)} mm
          </text>
          <rect
            x={0}
            y={m.py(sec.z) - 9}
            width={w}
            height={18}
            fill="transparent"
            className={i === 0 ? 'cursor-pointer' : 'cursor-ns-resize'}
            onPointerDown={(e) => {
              setLoftSel(i)
              if (i > 0) {
                setDrag(i)
                svg.current?.setPointerCapture(e.pointerId)
              }
            }}
          />
        </g>
      ))}
    </svg>
  )
}

// --- Plan view -------------------------------------------------------------------------------------------------------

function PlanView({ loft, sel, w, h }: { loft: LoftData; sel: number; w: number; h: number }) {
  const { updateSection, setLoftPoint } = useStore.getState()
  const point = useStore((s) => s.loftPoint)
  const deg = degreeFor(loft.continuity)
  const sec = loft.sections[sel]
  const svg = useRef<SVGSVGElement>(null)
  const [drag, setDrag] = useState<number | null>(null)
  const near = [loft.sections[sel - 1], loft.sections[sel + 1]].filter(Boolean)
  let R = 10
  for (const s of [sec, ...near]) for (const q of s.points) R = Math.max(R, Math.abs(q.x), Math.abs(q.y))
  R *= 1.15
  const m = fit(-R, R, -R, R, w, h)
  const curve = (s: LoftSection) => poly(sampleClosed(s.points, deg, 240).map(([x, y]) => [m.px(x), m.py(y)]), true)

  const linked = point !== null && sec.symmetry && point < sec.points.length ? linkedPoints(sec.points, point, sec.symmetry) : []

  // Delete removes the picked point (keeping at least the minimum).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (point === null || (e.key !== 'Delete' && e.key !== 'Backspace')) return
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return
      const points = sec.symmetry ? symDelete(sec.points, point, sec.symmetry) : sec.points.length > LOFT_LIMITS.minPoints ? sec.points.filter((_, i) => i !== point) : null
      if (!points) return
      e.preventDefault()
      updateSection(sel, { shape: customOf(sec), points })
      setLoftPoint(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [point, sec, sel, updateSection, setLoftPoint])

  return (
    <svg
      ref={svg}
      width={w}
      height={h}
      className="absolute inset-0 touch-none select-none"
      onPointerDown={(e) => e.target === svg.current && setLoftPoint(null)}
      onDoubleClick={(e) => {
        if (sec.points.length >= LOFT_LIMITS.maxPoints) return
        const [px, py] = localXY(e, svg.current!)
        const { section, index } = insertPoint(sec, m.mx(px), m.my(py))
        if (sec.symmetry) {
          const q = section.points[index]
          const points = symInsert(sec.points, q.x, q.y, q.dz, sec.symmetry)
          if (!points) return
          updateSection(sel, { shape: customOf(sec), points })
          setLoftPoint(points.findIndex((p) => Math.hypot(p.x - q.x, p.y - q.y) < 0.6))
          return
        }
        updateSection(sel, section)
        setLoftPoint(index)
      }}
      onPointerMove={(e) => {
        if (drag === null) return
        const [px, py] = localXY(e, svg.current!)
        const x = Math.round(m.mx(px) * 10) / 10
        const y = Math.round(m.my(py) * 10) / 10
        if (sec.symmetry) {
          // Every copy follows; points are kept in angle order, so the dragged one may get a new index.
          const r = symMove(sec.points, drag, { x, y, dz: sec.points[drag].dz }, sec.symmetry)
          updateSection(sel, { shape: customOf(sec), points: r.points })
          setDrag(r.index)
          setLoftPoint(r.index)
          return
        }
        updateSection(sel, { shape: customOf(sec), points: sec.points.map((q, i) => (i === drag ? { ...q, x, y } : q)) })
      }}
      onPointerUp={() => setDrag(null)}
    >
      <line x1={0} x2={w} y1={m.py(0)} y2={m.py(0)} className="stroke-line" />
      <line x1={m.px(0)} x2={m.px(0)} y1={0} y2={h} className="stroke-line" />
      <text x={m.px(R) - 22} y={m.py(0) - 5} fontSize={10} className="fill-muted">
        0°
      </text>
      <text x={m.px(0) + 5} y={m.py(R) + 12} fontSize={10} className="fill-muted">
        90°
      </text>
      {near.map((s, i) => (
        <path key={i} d={curve(s)} fill="none" className="stroke-muted" strokeDasharray="4 4" opacity={0.6} pointerEvents="none" />
      ))}
      {sec.symmetry &&
        Array.from({ length: Math.round((2 * Math.PI) / sliceAngle(sec.symmetry)) }, (_, k) => {
          const a = k * sliceAngle(sec.symmetry!)
          // Repeat edges solid, mirror lines dashed.
          const mirrorLine = sec.symmetry!.mirror && k % 2 === 1
          return (
            <line key={k} x1={m.px(0)} y1={m.py(0)} x2={m.px(R * Math.cos(a))} y2={m.py(R * Math.sin(a))} className="stroke-accent" strokeOpacity={0.35} strokeDasharray={mirrorLine ? '4 4' : undefined} pointerEvents="none" />
          )
        })}
      <path d={curve(sec)} className="fill-accent-soft stroke-accent" strokeWidth={2.25} pointerEvents="none" />
      <path d={poly(sec.points.map((q) => [m.px(q.x), m.py(q.y)]), true)} fill="none" className="stroke-muted" strokeDasharray="3 3" pointerEvents="none" />
      {sec.points.map((q, i) => (
        <g key={i}>
          <circle cx={m.px(q.x)} cy={m.py(q.y)} r={5} className={i === point ? 'fill-accent stroke-accent' : linked.includes(i) ? 'fill-accent/40 stroke-accent' : 'fill-panel stroke-accent'} strokeWidth={2} pointerEvents="none" />
          <circle
            cx={m.px(q.x)}
            cy={m.py(q.y)}
            r={13}
            fill="transparent"
            className="cursor-grab active:cursor-grabbing"
            onDoubleClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => {
              setLoftPoint(i)
              setDrag(i)
              svg.current?.setPointerCapture(e.pointerId)
            }}
          />
        </g>
      ))}
    </svg>
  )
}

// --- Z strip ---------------------------------------------------------------------------------------------------------

function StripView({ loft, sel, w, h }: { loft: LoftData; sel: number; w: number; h: number }) {
  const { updateSection, setLoftPoint } = useStore.getState()
  const point = useStore((s) => s.loftPoint)
  const deg = degreeFor(loft.continuity)
  const sec = loft.sections[sel]
  const svg = useRef<SVGSVGElement>(null)
  const [drag, setDrag] = useState<number | null>(null)
  const A = 360
  const total = useMemo(() => polarSection(sec, deg, A).off, [sec, deg])
  const tools = useMemo(() => polarSection({ ...sec, points: sec.points.map((q) => ({ ...q, dz: 0 })) }, deg, A).off, [sec, deg])
  const linked = point !== null && sec.symmetry && point < sec.points.length ? linkedPoints(sec.points, point, sec.symmetry) : []
  const handles = sec.points.map((q, i) => {
    const ang = ((((Math.atan2(q.y, q.x) * 180) / Math.PI) % 360) + 360) % 360
    const tool = toolOffset(sec, q.x, q.y)
    return { i, ang, tool, v: q.dz + tool }
  })
  let range = 10
  for (const v of total) range = Math.max(range, Math.abs(v))
  for (const hd of handles) range = Math.max(range, Math.abs(hd.v))
  range *= 1.3
  const pad = 18
  const px = (a: number) => pad + (a / 360) * (w - 2 * pad)
  const py = (v: number) => h / 2 - (v / range) * (h / 2 - pad)
  const my = (y: number) => ((h / 2 - y) / (h / 2 - pad)) * range
  const line = (arr: Float64Array) => poly([...Array.from(arr, (v, a) => [px(a), py(v)] as [number, number]), [px(360), py(arr[0])]])
  const flat = sel === 0
  return (
    <svg
      ref={svg}
      width={w}
      height={h}
      className="absolute inset-0 touch-none select-none"
      onPointerMove={(e) => {
        if (drag === null) return
        const [, y] = localXY(e, svg.current!)
        const hd = handles[drag]
        const dz = Math.round((my(y) - hd.tool) * 10) / 10
        if (sec.symmetry) {
          const r = symMove(sec.points, drag, { ...sec.points[drag], dz }, sec.symmetry)
          updateSection(sel, { points: r.points })
          setDrag(r.index)
          setLoftPoint(r.index)
          return
        }
        updateSection(sel, { points: sec.points.map((q, i) => (i === drag ? { ...q, dz } : q)) })
      }}
      onPointerUp={() => setDrag(null)}
    >
      {[0, 90, 180, 270, 360].map((a) => (
        <g key={a}>
          <line x1={px(a)} x2={px(a)} y1={pad / 2} y2={h - pad / 2} className="stroke-line" />
          <text x={px(a) + 3} y={h - 4} fontSize={10} className="fill-muted">
            {a}°
          </text>
        </g>
      ))}
      <line x1={pad} x2={w - pad} y1={py(0)} y2={py(0)} className="stroke-muted" strokeWidth={1.25} />
      <text x={pad + 3} y={pad} fontSize={10} className="fill-muted">
        +{(range / 1.3).toFixed(0)} mm
      </text>
      {!flat && <path d={line(tools)} fill="none" className="stroke-muted" strokeDasharray="5 4" pointerEvents="none" />}
      <path d={line(total)} fill="none" className="stroke-accent" strokeWidth={2.25} pointerEvents="none" />
      {!flat &&
        handles.map((hd) => (
          <g key={hd.i}>
            <circle cx={px(hd.ang)} cy={py(hd.v)} r={5} className={hd.i === point ? 'fill-accent stroke-accent' : linked.includes(hd.i) ? 'fill-accent/40 stroke-accent' : 'fill-panel stroke-accent'} strokeWidth={2} pointerEvents="none" />
            <circle
              cx={px(hd.ang)}
              cy={py(hd.v)}
              r={13}
              fill="transparent"
              className="cursor-ns-resize"
              onPointerDown={(e) => {
                setLoftPoint(hd.i)
                setDrag(hd.i)
                svg.current?.setPointerCapture(e.pointerId)
              }}
            />
          </g>
        ))}
    </svg>
  )
}
