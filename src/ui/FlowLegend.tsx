import { useStore } from '../state/store'
import { FLOW_GRADIENT_CSS } from '../core/flow'

/** Key for the flow heatmap: 0 … 150 % of a normal wall bead. */
export function FlowLegend() {
  // On a non-planar loft E follows the layer thickness, so the flow heatmap is the thickness map.
  const loft = useStore((s) => s.project.design.source === 'loft')
  return (
    <div className="pointer-events-none absolute inset-x-2 top-2 rounded-lg md:inset-x-auto md:bottom-20 md:left-4 md:top-auto md:w-56 border border-line bg-panel/90 px-3 py-2 text-[11px] text-muted backdrop-blur">
      <div className="mb-1 font-medium text-fg">{loft ? 'Layer thickness (and flow) vs normal' : 'Flow vs normal wall bead'}</div>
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
