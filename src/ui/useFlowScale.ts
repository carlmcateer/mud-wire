import { useMemo } from 'react'
import { autoFlowSpan, flowSpan, relativeFlow } from '../core/flow'
import type { Toolpath } from '../core/toolpath'
import type { PrintSettings } from '../core/types'
import { useStore } from '../state/store'

/** The heatmap's relative flow per point (when `on`) and its colour span, from the chosen range. */
export function useFlowScale(tp: Toolpath, print: PrintSettings, on: boolean): { flow: Float32Array | null; span: number } {
  const range = useStore((s) => s.flowRange)
  // The print settings only matter while it's on (`on && print` stays `false` otherwise).
  const flow = useMemo(() => (on ? relativeFlow(tp, print) : null), [on, tp, on && print]) // eslint-disable-line react-hooks/exhaustive-deps
  const span = useMemo(
    () => (flow ? flowSpan(range, () => autoFlowSpan(tp, flow, print.pointsPerRev)) : 0.5),
    [flow, range, tp, print.pointsPerRev],
  )
  return { flow, span }
}
