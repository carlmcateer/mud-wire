import { useRef } from 'react'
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

