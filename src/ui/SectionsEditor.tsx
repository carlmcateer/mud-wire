import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { BoxSelect, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { baseShape, buildLoftField, customOf, linkedPoints, nearestPoint, sliceAngle, symDelete, symInsert, symTurn, degreeFor, insertPoint, isFlat, resetHeights, resetShape, LOFT_LIMITS, polarSection, sampleClosed, sectionAfter, toolOffset } from '../core/loft'
import type { LoftData, LoftPoint, LoftSection } from '../core/types'
import { displayPos, drawnPivotOf, sectionRefs, type PointRef } from '../core/loftEdit'
import { useStore } from '../state/store'
import { AXIS_COLOR, pickOnDown, useMarquee, useSelectAll, useXformDrag } from './loftPicking'

/**
 * The Profile view for a non-planar loft: a side view of the sections (pick one, drag it up or down), the picked
 * section from above (drag its control points), and its Z offsets unrolled round 0–360° (drag points up or down).
 * Everything is in design (fired) mm.
 */
export function SectionsEditor({ loft }: { loft: LoftData }) {
  const sel = Math.min(useStore((s) => s.loftSel), loft.sections.length - 1)
  const { setLoft, setLoftSel, updateSection, setLoftPicks } = useStore.getState()
  const sec = loft.sections[sel]
  const canAdd = loft.sections.length < LOFT_LIMITS.maxSections
  const canRemove = sel > 0 && loft.sections.length > LOFT_LIMITS.minSections
  return (
    <div className="flex h-full w-full flex-col gap-2 p-2 md:flex-row">
      <Panel
        className="min-h-[220px] md:w-[42%]"
        title="Side view"
        hint="Click a curve to pick its section, or a point · drag a label to raise a section · the gumball moves X and Z · drag a box to pick · ⌘/Ctrl+A picks all."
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
          hint="Click or Shift-click points, then drag them or the gumball (Shift-drag a box scales evenly) · double-click adds · Delete removes."
          corner={
            <div className="flex">
            <ResetButton
              label="Pick all"
              title="Pick every point of this section (Esc clears)"
              icon={<BoxSelect size={13} />}
              disabled={false}
              onClick={() => setLoftPicks(sectionRefs(loft, sel), sel)}
            />
            <ResetButton
              label="Reset shape"
              title={`Put the points back on the ${baseShape(sec).kind} this section was made from`}
              disabled={sec.shape.kind !== 'custom'}
              onClick={() => {
                updateSection(sel, resetShape(sec, loft.continuity))
                setLoftPicks([])
              }}
            />
            </div>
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

function ResetButton({ label, title, disabled, onClick, icon }: { label: string; title: string; disabled: boolean; onClick: () => void; icon?: ReactNode }) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={onClick}
      className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] text-muted hover:bg-panel-2 hover:text-fg disabled:opacity-35 disabled:hover:bg-transparent"
    >
      {icon ?? <RotateCcw size={13} />} {label}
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
  const xd = useXformDrag()
  const [drag, setDrag] = useState<number | null>(null)
  // The view's scale is frozen while dragging, so the drawing doesn't slide under the pointer.
  const [frozen, setFrozen] = useState<{ R: number; top: number } | null>(null)
  const dragFrom = useRef<{ x: number; y: number; kind: 'free' | 'x' | 'z' | 'rot' | 'sx' | 'sz'; px: number; py: number } | null>(null)
  const R = frozen?.R ?? F.maxR * 1.15
  const top = frozen?.top ?? F.maxTop
  const m = fit(-R, R, -top * 0.04, top * 1.06, w, h)
  const picks = useStore((s) => s.loftPicks)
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
  const all = loft.sections.flatMap((_, s) => sectionRefs(loft, s))
  const at = (r: PointRef) => {
    const [x, , z] = displayPos(loft, r)
    return { x: m.px(x), y: m.py(z) }
  }
  const marquee = useMarquee(svg, () => all.map((ref) => ({ ref, ...at(ref) })))
  const targetAll = useSelectAll(() => ({ refs: all }))
  const linked = new Set<string>()
  for (const r of picks) {
    const sec = loft.sections[r.s]
    if (sec?.symmetry && sec.points[r.i]) for (const i of linkedPoints(sec.points, r.i, sec.symmetry)) linked.add(`${r.s}:${i}`)
  }
  const live = picks.filter((r) => !!loft.sections[r.s]?.points[r.i])
  const piv = live.length ? drawnPivotOf(loft, live) : null
  const P = piv ? { x: m.px(piv[0]), y: m.py(piv[2]) } : null

  const begin = (e: RPointerEvent, kind: NonNullable<typeof dragFrom.current>['kind'], refs: PointRef[]) => {
    const [x, y] = localXY(e, svg.current!)
    dragFrom.current = { x, y, kind, px: P?.x ?? x, py: P?.y ?? y }
    setFrozen({ R, top })
    xd.begin(refs)
    svg.current?.setPointerCapture(e.pointerId)
  }
  const arc = P ? `M ${P.x + 46 * Math.cos(0.35)} ${P.y - 46 * Math.sin(0.35)} A 46 46 0 0 0 ${P.x + 46 * Math.cos(1.22)} ${P.y - 46 * Math.sin(1.22)}` : ''

  return (
    <svg
      ref={svg}
      width={w}
      height={h}
      className="absolute inset-0 touch-none select-none"
      onPointerEnter={targetAll}
      onPointerDown={(e) => marquee.start(e)}
      onPointerMove={(e) => {
        if (marquee.move(e)) return
        const [x, y] = localXY(e, svg.current!)
        if (drag !== null) {
          const lo = loft.sections[drag - 1].z + LOFT_LIMITS.minGap
          const next = loft.sections[drag + 1]
          const hi = next ? next.z - LOFT_LIMITS.minGap : 5000
          updateSection(drag, { z: Math.round(Math.min(Math.max(m.my(y), lo), hi)) })
          return
        }
        const d = dragFrom.current
        if (!d || !xd.active()) return
        const dx = (x - d.x) / m.s
        const dz = -(y - d.y) / m.s
        switch (d.kind) {
          case 'free':
            return xd.update({ move: [dx, 0, dz] })
          case 'x':
            return xd.update({ move: [dx, 0, 0] })
          case 'z':
            return xd.update({ move: [0, 0, dz] })
          case 'rot': {
            // Counter-clockwise on screen (x right, z up) is a negative turn about Y.
            const a0 = Math.atan2(-(d.y - d.py), d.x - d.px)
            const a1 = Math.atan2(-(y - d.py), x - d.px)
            return xd.update({ rotate: { axis: 1, rad: -(a1 - a0) } })
          }
          // Scale: 150 px of drag adds 100 %. Shift scales evenly on all three axes.
          case 'sx': {
            const f = Math.max(1 + (x - d.x) / 150, 0.05)
            return xd.update({ scale: e.shiftKey ? [f, f, f] : [f, 1, 1] })
          }
          case 'sz': {
            const f = Math.max(1 - (y - d.y) / 150, 0.05)
            return xd.update({ scale: e.shiftKey ? [f, f, f] : [1, 1, f] })
          }
        }
      }}
      onPointerUp={() => {
        if (marquee.end()) return
        setDrag(null)
        dragFrom.current = null
        xd.end()
        setFrozen(null)
      }}
    >
      <line x1={0} x2={w} y1={m.py(0)} y2={m.py(0)} className="stroke-muted" strokeWidth={1.5} />
      <line x1={m.px(0)} x2={m.px(0)} y1={0} y2={h} className="stroke-muted" strokeDasharray="6 4" opacity={0.5} />
      <path d={outline} className="fill-accent-soft stroke-accent" strokeWidth={1.5} strokeOpacity={0.5} />
      {loft.sections.map((sec, i) => (
        <g key={i}>
          <path d={curves[i]} fill="none" className={i === sel ? 'stroke-accent' : 'stroke-muted'} strokeWidth={i === sel ? 2.25 : 1.25} pointerEvents="none" />
          {/* Click a curve to pick its whole section (Shift adds it). */}
          <path
            d={curves[i]}
            fill="none"
            stroke="transparent"
            strokeWidth={10}
            className="cursor-pointer"
            onPointerDown={(e) => {
              e.stopPropagation()
              const { loftPicks, setLoftPicks } = useStore.getState()
              const mine = sectionRefs(loft, i)
              setLoftPicks(e.shiftKey ? [...loftPicks.filter((r) => r.s !== i), ...mine] : mine, i)
            }}
          />
          <text x={8} y={m.py(sec.z) - 4} fontSize={10} className={i === sel ? 'fill-accent font-semibold' : 'fill-muted'}>
            {i + 1} · {Math.round(sec.z)} mm
          </text>
          {/* The section's label strip on the left: click to show it, drag to change its height. */}
          <rect
            x={0}
            y={m.py(sec.z) - 9}
            width={70}
            height={18}
            fill="transparent"
            className={i === 0 ? 'cursor-pointer' : 'cursor-ns-resize'}
            onPointerDown={(e) => {
              e.stopPropagation()
              setLoftSel(i)
              if (i > 0) {
                setDrag(i)
                setFrozen({ R, top })
                svg.current?.setPointerCapture(e.pointerId)
              }
            }}
          />
        </g>
      ))}
      {all.map((ref) => {
        const { x, y } = at(ref)
        const key = `${ref.s}:${ref.i}`
        const picked = picks.some((r) => r.s === ref.s && r.i === ref.i)
        const cls = picked ? 'fill-accent stroke-accent' : linked.has(key) ? 'fill-accent/40 stroke-accent' : 'fill-panel stroke-accent'
        return (
          <g key={key} opacity={picked || ref.s === sel ? 1 : 0.55}>
            <circle cx={x} cy={y} r={4} className={cls} strokeWidth={1.5} pointerEvents="none" />
            <circle
              cx={x}
              cy={y}
              r={10}
              fill="transparent"
              className="cursor-grab active:cursor-grabbing"
              onPointerDown={(e) => {
                e.stopPropagation()
                const refs = pickOnDown(ref, e.shiftKey)
                if (refs.some((r) => r.s === ref.s && r.i === ref.i)) begin(e, 'free', refs)
              }}
            />
          </g>
        )
      })}
      {P && (
        <g>
          {/* Gumball: X and Z arrows and boxes, the XZ square, and the arc turning about Y. */}
          <path d={arc} fill="none" stroke={AXIS_COLOR[1]} strokeWidth={2.5} pointerEvents="none" />
          <Grab cursor="cursor-alias" onDown={(e) => begin(e, 'rot', picks)}>
            <path d={arc} fill="none" stroke="transparent" strokeWidth={14} />
          </Grab>
          <Grab onDown={(e) => begin(e, 'x', picks)} cursor="cursor-ew-resize">
            <Arrow x={P.x} y={P.y} dx={64} dy={0} color={AXIS_COLOR[0]} />
          </Grab>
          <Grab onDown={(e) => begin(e, 'z', picks)} cursor="cursor-ns-resize">
            <Arrow x={P.x} y={P.y} dx={0} dy={-64} color={AXIS_COLOR[2]} />
          </Grab>
          <Grab onDown={(e) => begin(e, 'sx', picks)} cursor="cursor-ew-resize">
            <rect x={P.x + 34} y={P.y - 4} width={8} height={8} fill="var(--panel)" stroke={AXIS_COLOR[0]} strokeWidth={2} />
          </Grab>
          <Grab onDown={(e) => begin(e, 'sz', picks)} cursor="cursor-ns-resize">
            <rect x={P.x - 4} y={P.y - 42} width={8} height={8} fill="var(--panel)" stroke={AXIS_COLOR[2]} strokeWidth={2} />
          </Grab>
          <Grab onDown={(e) => begin(e, 'free', picks)} cursor="cursor-move">
            <rect x={P.x + 10} y={P.y - 22} width={12} height={12} fill={AXIS_COLOR[1]} fillOpacity={0.35} stroke={AXIS_COLOR[1]} strokeWidth={1.5} />
          </Grab>
          <circle cx={P.x} cy={P.y} r={3} fill="var(--fg)" pointerEvents="none" />
        </g>
      )}
      <MarqueeRect rect={marquee.rect} />
    </svg>
  )
}

// --- Picking and dragging (shared by the top view and the height strip) --------------------------------------------

/** Delete removes the picked points of section `sel` (with their copies); Escape clears the picks. */
function usePickKeys(loft: LoftData, sel: number) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return
      const { loftPicks, setLoftPicks, updateSection } = useStore.getState()
      if (e.key === 'Escape') return setLoftPicks([])
      if (e.key !== 'Delete' && e.key !== 'Backspace') return
      const sec = loft.sections[sel]
      const gone = loftPicks.filter((r) => r.s === sel && sec.points[r.i]).map((r) => sec.points[r.i])
      if (gone.length === 0) return
      let points: LoftPoint[] | null = sec.points
      if (sec.symmetry) {
        for (const g of gone) {
          if (!points) break
          const i = nearestPoint(points, g.x, g.y)
          if (Math.hypot(points[i].x - g.x, points[i].y - g.y) > 0.6) continue // already gone with a copy
          points = symDelete(points, i, sec.symmetry)
        }
      } else {
        points = sec.points.filter((p) => !gone.includes(p))
        if (points.length < LOFT_LIMITS.minPoints) points = null
      }
      if (!points) return
      e.preventDefault()
      updateSection(sel, { shape: customOf(sec), points })
      setLoftPicks(loftPicks.filter((r) => r.s !== sel))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [loft, sel])
}

/** The picks in section `sel`, and the copies of those points (symmetric sections). */
function usePicksIn(sec: LoftSection, sel: number) {
  const picks = useStore((s) => s.loftPicks)
  const mine = picks.filter((r) => r.s === sel && r.i < sec.points.length).map((r) => r.i)
  const linked = sec.symmetry ? [...new Set(mine.flatMap((i) => linkedPoints(sec.points, i, sec.symmetry!)))] : []
  return { picks, mine, linked }
}

const pointClass = (i: number, mine: number[], linked: number[]) =>
  mine.includes(i) ? 'fill-accent stroke-accent' : linked.includes(i) ? 'fill-accent/40 stroke-accent' : 'fill-panel stroke-accent'

/** A gumball handle in a 2D panel: a coloured shape over an invisible, wider grab area. */
function Grab({ children, onDown, cursor = 'cursor-grab' }: { children: ReactNode; onDown: (e: RPointerEvent) => void; cursor?: string }) {
  return (
    <g
      className={`${cursor} [&>*]:transition-opacity hover:[&>*]:opacity-70`}
      onPointerDown={(e) => {
        e.stopPropagation()
        onDown(e)
      }}
    >
      {children}
    </g>
  )
}

function Arrow({ x, y, dx, dy, color }: { x: number; y: number; dx: number; dy: number; color: string }) {
  const len = Math.hypot(dx, dy)
  const ux = dx / len
  const uy = dy / len
  const hx = x + dx
  const hy = y + dy
  return (
    <>
      <line x1={x} y1={y} x2={hx - ux * 9} y2={hy - uy * 9} stroke={color} strokeWidth={2.5} />
      <polygon points={`${hx},${hy} ${hx - ux * 11 - uy * 5},${hy - uy * 11 + ux * 5} ${hx - ux * 11 + uy * 5},${hy - uy * 11 - ux * 5}`} fill={color} />
      <line x1={x} y1={y} x2={hx} y2={hy} stroke="transparent" strokeWidth={16} />
    </>
  )
}

/** The box being dragged out for box selection. */
function MarqueeRect({ rect }: { rect: { x: number; y: number; width: number; height: number } | null }) {
  if (!rect) return null
  return <rect {...rect} className="fill-accent/10 stroke-accent" strokeDasharray="4 3" strokeWidth={1} pointerEvents="none" />
}

// --- Plan view -------------------------------------------------------------------------------------------------------

function PlanView({ loft, sel, w, h }: { loft: LoftData; sel: number; w: number; h: number }) {
  const { updateSection, setLoftPicks } = useStore.getState()
  const deg = degreeFor(loft.continuity)
  const sec = loft.sections[sel]
  const svg = useRef<SVGSVGElement>(null)
  const xd = useXformDrag()
  // The view's scale is frozen while dragging, so the drawing doesn't slide under the pointer.
  const [frozenR, setFrozenR] = useState<number | null>(null)
  const dragFrom = useRef<{ x: number; y: number; kind: 'move' | 'x' | 'y' | 'rot' | 'sx' | 'sy'; px: number; py: number } | null>(null)
  const near = [loft.sections[sel - 1], loft.sections[sel + 1]].filter(Boolean)
  let R = 10
  for (const s of [sec, ...near]) for (const q of s.points) R = Math.max(R, Math.abs(q.x), Math.abs(q.y))
  R = frozenR ?? R * 1.15
  const m = fit(-R, R, -R, R, w, h)
  const curve = (s: LoftSection) => poly(sampleClosed(s.points, deg, 240).map(([x, y]) => [m.px(x), m.py(y)]), true)
  const { picks, mine, linked } = usePicksIn(sec, sel)
  usePickKeys(loft, sel)
  const gumPicks = picks.filter((r) => r.s === sel)
  const piv = gumPicks.length ? drawnPivotOf(loft, gumPicks) : null
  const P = piv ? { x: m.px(piv[0]), y: m.py(piv[1]) } : null

  const marquee = useMarquee(svg, () => sec.points.map((q, i) => ({ ref: { s: sel, i }, x: m.px(q.x), y: m.py(q.y) })))
  const targetAll = useSelectAll(() => ({ refs: sectionRefs(loft, sel), sel }))

  const begin = (e: RPointerEvent, kind: NonNullable<typeof dragFrom.current>['kind'], refs: PointRef[]) => {
    const [x, y] = localXY(e, svg.current!)
    dragFrom.current = { x, y, kind, px: P?.x ?? x, py: P?.y ?? y }
    setFrozenR(R)
    xd.begin(refs)
    svg.current?.setPointerCapture(e.pointerId)
  }

  return (
    <svg
      ref={svg}
      width={w}
      height={h}
      className="absolute inset-0 touch-none select-none"
      onPointerEnter={targetAll}
      onPointerDown={(e) => marquee.start(e)}
      onDoubleClick={(e) => {
        if (sec.points.length >= LOFT_LIMITS.maxPoints) return
        const [px, py] = localXY(e, svg.current!)
        const { section, index } = insertPoint(sec, m.mx(px), m.my(py))
        if (sec.symmetry) {
          const q = section.points[index]
          const points = symInsert(sec.points, q.x, q.y, q.dz, sec.symmetry)
          if (!points) return
          updateSection(sel, { shape: customOf(sec), points })
          setLoftPicks([{ s: sel, i: nearestPoint(points, q.x, q.y) }], sel)
          return
        }
        updateSection(sel, section)
        setLoftPicks([{ s: sel, i: index }], sel)
      }}
      onPointerMove={(e) => {
        if (marquee.move(e)) return
        const d = dragFrom.current
        if (!d || !xd.active()) return
        const [x, y] = localXY(e, svg.current!)
        const dx = (x - d.x) / m.s
        const dy = -(y - d.y) / m.s
        switch (d.kind) {
          case 'move':
            return xd.update({ move: [dx, dy, 0] })
          case 'x':
            return xd.update({ move: [dx, 0, 0] })
          case 'y':
            return xd.update({ move: [0, dy, 0] })
          case 'rot': {
            const a0 = Math.atan2(-(d.y - d.py), d.x - d.px)
            const a1 = Math.atan2(-(y - d.py), x - d.px)
            return xd.update({ rotate: { axis: 2, rad: a1 - a0 } })
          }
          // Scale: 150 px of drag adds 100 %. Shift scales X and Y evenly.
          case 'sx': {
            const f = Math.max(1 + (x - d.x) / 150, 0.05)
            return xd.update({ scale: [f, e.shiftKey ? f : 1, 1] })
          }
          case 'sy': {
            const f = Math.max(1 - (y - d.y) / 150, 0.05)
            return xd.update({ scale: [e.shiftKey ? f : 1, f, 1] })
          }
        }
      }}
      onPointerUp={() => {
        if (marquee.end()) return
        dragFrom.current = null
        xd.end()
        setFrozenR(null)
      }}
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
          const a = k * sliceAngle(sec.symmetry!) + symTurn(sec.symmetry!)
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
          <circle cx={m.px(q.x)} cy={m.py(q.y)} r={5} className={pointClass(i, mine, linked)} strokeWidth={2} pointerEvents="none" />
          <circle
            cx={m.px(q.x)}
            cy={m.py(q.y)}
            r={13}
            fill="transparent"
            className="cursor-grab active:cursor-grabbing"
            onDoubleClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => {
              e.stopPropagation()
              const refs = pickOnDown({ s: sel, i }, e.shiftKey)
              if (refs.some((r) => r.s === sel && r.i === i)) begin(e, 'move', refs)
            }}
          />
        </g>
      ))}
      {P && (
        <g>
          {/* Gumball: scale boxes and arrows on X and Y, the XY square, and the Z rotation arc. */}
          <path
            d={`M ${P.x + 46 * Math.cos(0.35)} ${P.y - 46 * Math.sin(0.35)} A 46 46 0 0 0 ${P.x + 46 * Math.cos(1.22)} ${P.y - 46 * Math.sin(1.22)}`}
            fill="none"
            stroke={AXIS_COLOR[2]}
            strokeWidth={2.5}
            pointerEvents="none"
          />
          <Grab cursor="cursor-alias" onDown={(e) => begin(e, 'rot', picks)}>
            <path d={`M ${P.x + 46 * Math.cos(0.35)} ${P.y - 46 * Math.sin(0.35)} A 46 46 0 0 0 ${P.x + 46 * Math.cos(1.22)} ${P.y - 46 * Math.sin(1.22)}`} fill="none" stroke="transparent" strokeWidth={14} />
          </Grab>
          <Grab onDown={(e) => begin(e, 'x', picks)} cursor="cursor-ew-resize">
            <Arrow x={P.x} y={P.y} dx={64} dy={0} color={AXIS_COLOR[0]} />
          </Grab>
          <Grab onDown={(e) => begin(e, 'y', picks)} cursor="cursor-ns-resize">
            <Arrow x={P.x} y={P.y} dx={0} dy={-64} color={AXIS_COLOR[1]} />
          </Grab>
          <Grab onDown={(e) => begin(e, 'sx', picks)} cursor="cursor-ew-resize">
            <rect x={P.x + 34} y={P.y - 4} width={8} height={8} fill="var(--panel)" stroke={AXIS_COLOR[0]} strokeWidth={2} />
          </Grab>
          <Grab onDown={(e) => begin(e, 'sy', picks)} cursor="cursor-ns-resize">
            <rect x={P.x - 4} y={P.y - 42} width={8} height={8} fill="var(--panel)" stroke={AXIS_COLOR[1]} strokeWidth={2} />
          </Grab>
          <Grab onDown={(e) => begin(e, 'move', picks)} cursor="cursor-move">
            <rect x={P.x + 10} y={P.y - 22} width={12} height={12} fill={AXIS_COLOR[2]} fillOpacity={0.35} stroke={AXIS_COLOR[2]} strokeWidth={1.5} />
          </Grab>
          <circle cx={P.x} cy={P.y} r={3} fill="var(--fg)" pointerEvents="none" />
        </g>
      )}
      <MarqueeRect rect={marquee.rect} />
    </svg>
  )
}

// --- Z strip ---------------------------------------------------------------------------------------------------------

function StripView({ loft, sel, w, h }: { loft: LoftData; sel: number; w: number; h: number }) {
  const deg = degreeFor(loft.continuity)
  const sec = loft.sections[sel]
  const svg = useRef<SVGSVGElement>(null)
  const xd = useXformDrag()
  const dragFrom = useRef<{ y: number; kind: 'z' | 'sz'; py: number } | null>(null)
  const [frozen, setFrozen] = useState<number | null>(null)
  const A = 360
  const total = useMemo(() => polarSection(sec, deg, A).off, [sec, deg])
  const tools = useMemo(() => polarSection({ ...sec, points: sec.points.map((q) => ({ ...q, dz: 0 })) }, deg, A).off, [sec, deg])
  const { picks, mine, linked } = usePicksIn(sec, sel)
  const handles = sec.points.map((q, i) => {
    const ang = ((((Math.atan2(q.y, q.x) * 180) / Math.PI) % 360) + 360) % 360
    const tool = toolOffset(sec, q.x, q.y)
    return { i, ang, tool, v: q.dz + tool }
  })
  let range = 10
  for (const v of total) range = Math.max(range, Math.abs(v))
  for (const hd of handles) range = Math.max(range, Math.abs(hd.v))
  range = frozen ?? range * 1.3
  const pad = 18
  const px = (a: number) => pad + (a / 360) * (w - 2 * pad)
  const py = (v: number) => h / 2 - (v / range) * (h / 2 - pad)
  const mmPerPx = range / (h / 2 - pad)
  const line = (arr: Float64Array) => poly([...Array.from(arr, (v, a) => [px(a), py(v)] as [number, number]), [px(360), py(arr[0])]])
  const flat = sel === 0
  // The Z gumball sits over the first picked point of this section.
  const first = handles[mine[0]]
  const G = first && !flat ? { x: px(first.ang), y: py(first.v) } : null

  const marquee = useMarquee(svg, () => (flat ? [] : handles.map((hd) => ({ ref: { s: sel, i: hd.i }, x: px(hd.ang), y: py(hd.v) }))))
  const targetAll = useSelectAll(() => ({ refs: flat ? [] : sectionRefs(loft, sel), sel }))

  const begin = (e: RPointerEvent, kind: 'z' | 'sz', refs: PointRef[]) => {
    const [, y] = localXY(e, svg.current!)
    dragFrom.current = { y, kind, py: G?.y ?? y }
    setFrozen(range)
    xd.begin(refs, true)
    svg.current?.setPointerCapture(e.pointerId)
  }
  return (
    <svg
      ref={svg}
      width={w}
      height={h}
      className="absolute inset-0 touch-none select-none"
      onPointerEnter={targetAll}
      onPointerDown={(e) => marquee.start(e)}
      onPointerMove={(e) => {
        if (marquee.move(e)) return
        const d = dragFrom.current
        if (!d || !xd.active()) return
        const [, y] = localXY(e, svg.current!)
        if (d.kind === 'z') xd.update({ move: [0, 0, -(y - d.y) * mmPerPx] })
        else xd.update({ scale: [1, 1, Math.max(1 - (y - d.y) / 150, -5)] })
      }}
      onPointerUp={() => {
        if (marquee.end()) return
        dragFrom.current = null
        xd.end()
        setFrozen(null)
      }}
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
            <circle cx={px(hd.ang)} cy={py(hd.v)} r={5} className={pointClass(hd.i, mine, linked)} strokeWidth={2} pointerEvents="none" />
            <circle
              cx={px(hd.ang)}
              cy={py(hd.v)}
              r={13}
              fill="transparent"
              className="cursor-ns-resize"
              onPointerDown={(e) => {
                e.stopPropagation()
                const refs = pickOnDown({ s: sel, i: hd.i }, e.shiftKey)
                if (refs.some((r) => r.s === sel && r.i === hd.i)) begin(e, 'z', refs)
              }}
            />
          </g>
        ))}
      {G && (
        <g>
          <Grab onDown={(e) => begin(e, 'z', picks)} cursor="cursor-ns-resize">
            <Arrow x={G.x} y={G.y} dx={0} dy={-56} color={AXIS_COLOR[2]} />
          </Grab>
          <Grab onDown={(e) => begin(e, 'sz', picks)} cursor="cursor-ns-resize">
            <rect x={G.x - 4} y={G.y - 36} width={8} height={8} fill="var(--panel)" stroke={AXIS_COLOR[2]} strokeWidth={2} />
          </Grab>
        </g>
      )}
      <MarqueeRect rect={marquee.rect} />
    </svg>
  )
}
