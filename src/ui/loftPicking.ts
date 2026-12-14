import { useEffect, useRef, useState } from 'react'
import type { LoftData } from '../core/types'
import { pivotOf, transformLoft, type LoftXform, type PointRef, type Vec3 } from '../core/loftEdit'
import { useStore } from '../state/store'

export const AXIS_COLOR = ['#e5484d', '#30a46c', '#3e63dd'] // Rhino-style: X red, Y green, Z blue

/** Drags that transform the picked points: each update is applied to the loft as it was when the drag began. */
export function useXformDrag() {
  const start = useRef<{ loft: LoftData; refs: PointRef[]; c: Vec3; offsetsOnly: boolean } | null>(null)
  return {
    active: () => start.current !== null,
    begin(refs: PointRef[], offsetsOnly = false) {
      const loft = useStore.getState().project.design.loft
      if (!loft || refs.length === 0) return
      start.current = { loft, refs, c: pivotOf(loft, refs), offsetsOnly }
    },
    update(xf: LoftXform) {
      const st = start.current
      if (!st) return
      const r = transformLoft(st.loft, st.refs, xf, st.c, { offsetsOnly: st.offsetsOnly })
      useStore.getState().setLoft(r.loft)
      useStore.getState().setLoftPicks(r.refs)
    },
    end() {
      start.current = null
    },
  }
}

export const sameRef = (a: PointRef, b: PointRef) => a.s === b.s && a.i === b.i

/** Pick on pointer down: shift toggles the point in the picks; a plain click on an unpicked point picks only it. */
export function pickOnDown(ref: PointRef, shift: boolean): PointRef[] {
  const { loftPicks, setLoftPicks } = useStore.getState()
  const has = loftPicks.some((r) => sameRef(r, ref))
  const next = shift ? (has ? loftPicks.filter((r) => !sameRef(r, ref)) : [...loftPicks, ref]) : has ? loftPicks : [ref]
  setLoftPicks(next, ref.s)
  return next
}


// --- Cmd/Ctrl+A: pick every point of the view under the pointer -------------------------------------------------------

type AllFn = () => { refs: PointRef[]; sel?: number }
let selectAllTarget: { current: AllFn } | null = null

const isTextField = (t: EventTarget | null) => {
  const el = t as HTMLElement | null
  if (!el) return false
  if (el.tagName === 'TEXTAREA' || el.isContentEditable) return true
  if (el.tagName !== 'INPUT') return false
  const type = (el as HTMLInputElement).type
  return type === 'text' || type === 'number' || type === 'search' || type === ''
}

if (typeof window !== 'undefined')
  window.addEventListener('keydown', (e) => {
    if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'a') return
    if (!selectAllTarget || isTextField(e.target) || useStore.getState().project.design.source !== 'loft') return
    e.preventDefault()
    const { refs, sel } = selectAllTarget.current()
    useStore.getState().setLoftPicks(refs, sel)
  })

/**
 * Make a view the target of Cmd/Ctrl+A: call the returned function when the pointer enters it. The first view to
 * mount is the target until the pointer enters another.
 */
export function useSelectAll(fn: AllFn): () => void {
  const ref = useRef<AllFn>(fn)
  ref.current = fn
  useEffect(() => {
    if (!selectAllTarget) selectAllTarget = ref
    return () => {
      if (selectAllTarget === ref) selectAllTarget = null
    }
  }, [])
  // A stable function, so views can attach it as a DOM listener once.
  const enter = useRef(() => {
    selectAllTarget = ref
  })
  return enter.current
}

// --- Box selection in a 2D view ---------------------------------------------------------------------------------------

/**
 * Drag on empty space to pick the points inside a box (Shift adds to the picks). A click without dragging clears the
 * picks (Shift keeps them). `candidates` gives each pickable point's screen position in the view.
 */
export function useMarquee(svg: React.RefObject<SVGSVGElement | null>, candidates: () => { ref: PointRef; x: number; y: number }[]) {
  const box = useRef<{ x0: number; y0: number; x1: number; y1: number; add: boolean } | null>(null)
  const [, redraw] = useState(0)
  const xy = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = svg.current!.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top]
  }
  return {
    /** Start a box (call from the view's own pointer-down: handles stop their presses before it). */
    start(e: React.PointerEvent) {
      // Points and gumball handles stop their own presses, so anything reaching here is background.
      if (e.button !== 0) return false
      const [x, y] = xy(e)
      box.current = { x0: x, y0: y, x1: x, y1: y, add: e.shiftKey }
      svg.current?.setPointerCapture(e.pointerId)
      redraw((n) => n + 1)
      return true
    },
    move(e: React.PointerEvent) {
      if (!box.current) return false
      const [x, y] = xy(e)
      box.current = { ...box.current, x1: x, y1: y }
      redraw((n) => n + 1)
      return true
    },
    end() {
      const b = box.current
      if (!b) return false
      box.current = null
      redraw((n) => n + 1)
      const { loftPicks, setLoftPicks } = useStore.getState()
      if (Math.abs(b.x1 - b.x0) < 3 && Math.abs(b.y1 - b.y0) < 3) {
        if (!b.add) setLoftPicks([])
        return true
      }
      const [x0, x1] = [Math.min(b.x0, b.x1), Math.max(b.x0, b.x1)]
      const [y0, y1] = [Math.min(b.y0, b.y1), Math.max(b.y0, b.y1)]
      const inside = candidates()
        .filter((c) => c.x >= x0 && c.x <= x1 && c.y >= y0 && c.y <= y1)
        .map((c) => c.ref)
      const next = b.add ? [...loftPicks, ...inside.filter((r) => !loftPicks.some((q) => sameRef(q, r)))] : inside
      const secs = new Set(next.map((r) => r.s))
      setLoftPicks(next, secs.size === 1 ? next[0].s : undefined)
      return true
    },
    /** The box, to draw over the view. */
    rect: box.current
      ? {
          x: Math.min(box.current.x0, box.current.x1),
          y: Math.min(box.current.y0, box.current.y1),
          width: Math.abs(box.current.x1 - box.current.x0),
          height: Math.abs(box.current.y1 - box.current.y0),
        }
      : null,
  }
}
