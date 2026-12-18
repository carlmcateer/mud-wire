import { AlertTriangle, Loader2, OctagonAlert } from 'lucide-react'
import { formatDuration } from '../core/gcode'
import { layerLevel, type LayerRange, type Toolpath } from '../core/toolpath'
import { useStore } from '../state/store'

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
        {s.layers && <LayerHeights r={s.layers} feed={s.loftFeed} />}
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

const LEVEL_TEXT = { ok: 'text-fg', warn: 'text-warn', error: 'text-danger' } as const
const LEVEL_BG = { ok: 'bg-accent', warn: 'bg-warn', error: 'bg-danger' } as const

/** Non-planar loft: the thinnest and thickest layer against the limits, highlighted while the sections are edited. */
function LayerHeights({ r, feed }: { r: LayerRange; feed?: { min: number; max: number } }) {
  const editing = useStore((st) => st.view === 'profile' && st.project.design.source === 'loft')
  const lv = layerLevel(r)
  const worst = lv.thin === 'error' || lv.thick === 'error' ? 'error' : lv.thin === 'warn' || lv.thick === 'warn' ? 'warn' : 'ok'
  const scale = Math.max(r.nozzle, r.hi, r.max) * 1.15
  const x = (v: number) => `${(Math.min(Math.max(v, 0), scale) / scale) * 100}%`
  const w = (a: number, b: number) => `${((Math.min(b, scale) - Math.min(a, scale)) / scale) * 100}%`
  return (
    <div
      className={`mt-2 rounded-lg border-t border-line pt-2 text-[12px] ${editing ? 'border-transparent bg-accent-soft px-2 pb-2 ring-1 ring-accent' : ''}`}
      title="Thinnest and thickest layer on the loft. The shaded band is the allowed range (Slicing → Advanced); the tick is the set layer height; the red line is the nozzle diameter."
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-muted">Layer height</span>
        <span className="font-medium tabular-nums">
          <span className={LEVEL_TEXT[lv.thin]}>{r.min.toFixed(1)}</span>–<span className={LEVEL_TEXT[lv.thick]}>{r.max.toFixed(1)}</span> mm
        </span>
      </div>
      <div className="relative mt-1.5 h-2.5 rounded-full bg-line/60">
        <div className="absolute inset-y-0 rounded-full bg-fg/10" style={{ left: x(r.lo), width: w(r.lo, r.hi) }} />
        <div className={`absolute inset-y-0.5 rounded-full ${LEVEL_BG[worst]}`} style={{ left: x(r.min), width: `max(3px, ${w(r.min, r.max)})` }} />
        <div className="absolute -inset-y-0.5 w-px bg-fg" style={{ left: x(r.layer) }} />
        {r.nozzle < scale && <div className="absolute -inset-y-0.5 w-px bg-danger" style={{ left: x(r.nozzle) }} />}
      </div>
      <div className="mt-1 text-[10.5px] leading-snug text-muted tabular-nums">
        limits {r.lo.toFixed(1)}–{r.hi.toFixed(1)} mm · thinnest at {r.minZ.toFixed(0)} mm, thickest at {r.maxZ.toFixed(0)} mm
        {feed && feed.max - feed.min > 1 && <> · feed {Math.round(feed.min)}–{Math.round(feed.max)} mm/min</>}
      </div>
    </div>
  )
}
