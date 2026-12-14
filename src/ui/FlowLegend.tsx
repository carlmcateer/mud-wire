import { useStore } from '../state/store'
import { FLOW_GRADIENT_CSS, flowAt, type FlowRange } from '../core/flow'
import { Segmented } from './controls'

const pct = (v: number) => `${Math.round(v * 100)}%`

const RANGE_OPTIONS: { value: FlowRange; label: string; title: string }[] = [
  { value: 'auto', label: 'Auto', title: 'Fit the colours to this print' },
  { value: '10', label: '±10%', title: 'Fixed range: 91–110 %' },
  { value: '25', label: '±25%', title: 'Fixed range: 80–125 %' },
  { value: '50', label: '±50%', title: 'Fixed range: 67–150 %' },
]

/**
 * Key for the flow heatmap: a log scale centred on 100 %, from 1/(1 + span) to 1 + span, so half and double the clay
 * are equally far from green. The range is fitted to the print (Auto) or fixed.
 */
export function FlowLegend({ span }: { span: number }) {
  // On a non-planar loft E follows the layer thickness, so the flow heatmap is the thickness map.
  const loft = useStore((s) => s.project.design.source === 'loft')
  const range = useStore((s) => s.flowRange)
  const setRange = useStore((s) => s.setFlowRange)
  return (
    <div className="absolute inset-x-2 top-2 rounded-lg border border-line bg-panel/90 px-3 py-2 text-[11px] text-muted backdrop-blur md:inset-x-auto md:bottom-20 md:left-4 md:top-auto md:w-64">
      <div className="mb-1 font-medium text-fg">{loft ? 'Layer thickness (and flow) vs normal' : 'Flow vs normal wall bead'}</div>
      <div className="h-2 rounded-full" style={{ background: FLOW_GRADIENT_CSS }} />
      <div className="mt-1 flex justify-between tabular-nums">
        <span>≤{pct(flowAt(-1, span))}</span>
        <span>{pct(flowAt(-0.5, span))}</span>
        <span className="text-fg">100%</span>
        <span>{pct(flowAt(0.5, span))}</span>
        <span>≥{pct(flowAt(1, span))}</span>
      </div>
      <div className="mt-2">
        <Segmented<FlowRange> size="sm" value={range} onChange={setRange} options={RANGE_OPTIONS} />
      </div>
    </div>
  )
}
