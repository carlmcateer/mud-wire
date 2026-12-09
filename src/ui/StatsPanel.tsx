import { AlertTriangle, Loader2, OctagonAlert } from 'lucide-react'
import { formatDuration } from '../core/gcode'
import type { Toolpath } from '../core/toolpath'

export function StatsPanel({ tp, busy }: { tp: Toolpath; busy?: boolean }) {
  const s = tp.stats
  const items: [string, string][] = [
    ['Printed height', `${s.height.toFixed(0)} mm`],
    ['Max diameter', `${s.maxDiameter.toFixed(0)} mm`],
    ...(s.baseDiameter > s.maxDiameter + 1 ? ([['Base diameter', `${s.baseDiameter.toFixed(0)} mm`]] as [string, string][]) : []),
    ['Revolutions', `${s.revolutions.toFixed(0)} + ${s.baseLayers} base`],
    ['Print time', formatDuration(s.time)],
    ['Path length', `${(s.printLength / 1000).toFixed(1)} m`],
    ['Clay (approx.)', `${(s.volume / 1000).toFixed(2)} L · ${((s.volume * 1.9) / 1000).toFixed(1)} kg`],
  ]
  return (
    <div className="pointer-events-auto w-60 space-y-2">
      <div className="relative rounded-xl border border-line bg-panel/90 p-3 shadow-sm backdrop-blur">
        {busy && <Loader2 size={12} className="absolute -left-5 top-3 animate-spin text-muted" aria-label="Updating" />}
        <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-[12px]">
          {items.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted">{k}</dt>
              <dd className="text-right font-medium tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
      {tp.warnings.map((w, i) => (
        <div
          key={i}
          className={`flex gap-2 rounded-xl border bg-panel/90 p-2.5 text-[11.5px] leading-snug shadow-sm backdrop-blur ${
            w.level === 'error' ? 'border-danger/50 text-danger' : 'border-warn/50 text-warn'
          }`}
        >
          {w.level === 'error' ? <OctagonAlert size={15} className="mt-px shrink-0" /> : <AlertTriangle size={15} className="mt-px shrink-0" />}
          <span>{w.text}</span>
        </div>
      ))}
    </div>
  )
}
