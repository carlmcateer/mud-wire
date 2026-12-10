import { FLOW_GRADIENT_CSS } from '../core/flow'

/** Key for the flow heatmap: 0 … 150 % of a normal wall bead. */
export function FlowLegend() {
  return (
    <div className="pointer-events-none absolute bottom-20 left-4 w-56 rounded-lg border border-line bg-panel/90 px-3 py-2 text-[11px] text-muted backdrop-blur">
      <div className="mb-1 font-medium text-fg">Flow vs normal wall bead</div>
      <div className="h-2 rounded-full" style={{ background: FLOW_GRADIENT_CSS }} />
      <div className="mt-1 flex justify-between tabular-nums">
        <span>0%</span>
        <span>50%</span>
        <span>100%</span>
        <span>150%+</span>
      </div>
    </div>
  )
}
