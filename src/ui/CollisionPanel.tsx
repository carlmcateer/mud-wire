import { ShieldAlert, ShieldCheck } from 'lucide-react'
import type { CollisionArea } from '../core/collision'
import type { Toolpath } from '../core/toolpath'
import { useStore } from '../state/store'
import { HelpTip } from './HelpCard'

const zRange = (a: CollisionArea) => (Math.round(a.zMax) - Math.round(a.zMin) < 1 ? `z ${a.z.toFixed(0)} mm` : `z ${a.zMin.toFixed(0)}–${a.zMax.toFixed(0)} mm`)

/** Toolpath view: the on/off switch for the collision check and the list of places the nozzle hits earlier clay. */
export function CollisionPanel({ tp, allowance, selected, onJump }: { tp: Toolpath; allowance: number; selected: number | null; onJump: (a: CollisionArea, index: number) => void }) {
  const show = useStore((s) => s.showCollisions)
  const setShow = useStore((s) => s.setShowCollisions)
  const c = tp.collisions
  if (!c) return null
  const severe = (a: CollisionArea) => a.depth >= Math.max(allowance, 0.1) * 3
  const danger = c.areas.length > 0 && severe(c.areas[0])
  return (
    <div className="absolute left-4 top-14 w-64 rounded-lg border border-line bg-panel/90 text-[11px] shadow-sm backdrop-blur">
      <div className="flex items-center gap-2 px-3 py-2">
        {c.total > 0 ? <ShieldAlert size={14} className={danger ? 'text-danger' : 'text-warn'} /> : <ShieldCheck size={14} className="text-muted" />}
        <HelpTip id="toolpath.collisions" className="flex-1">
          <span className="font-medium text-fg">Nozzle collisions</span>
          {c.total > 0 && <span className={`ml-1.5 rounded-full px-1.5 py-px tabular-nums ${danger ? 'bg-danger/15 text-danger' : 'bg-warn/15 text-warn'}`}>{c.total}</span>}
        </HelpTip>
        <label className="flex cursor-pointer items-center gap-1.5 text-muted" title={show ? 'Hide the collision overlay' : 'Show the collision overlay'}>
          <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} className="accent-[var(--accent)]" />
          Show
        </label>
      </div>
      {show && (
        <div className="max-h-[38vh] overflow-y-auto border-t border-line px-1.5 py-1.5">
          {c.total === 0 && <p className="px-1.5 py-1 text-muted">No collisions with this nozzle.</p>}
          {c.areas.map((a, i) => (
            <button
              key={`${a.from}-${a.to}`}
              type="button"
              onClick={() => onJump(a, i)}
              className={`block w-full rounded-md px-1.5 py-1 text-left hover:bg-panel-2 ${selected === i ? 'bg-accent-soft ring-1 ring-accent' : ''}`}
            >
              <div className="flex justify-between gap-2 tabular-nums">
                <span className="text-fg">
                  {a.angle.toFixed(0)}° · {zRange(a)}
                </span>
                <span className={severe(a) ? 'text-danger' : 'text-warn'}>{a.depth.toFixed(1)} mm</span>
              </div>
              <div className="text-muted">
                {a.part === 'cone' ? 'Cone' : 'Tip rim'}
                {a.laps > 1 ? ` · ${a.laps} laps` : ''} · jump to deepest
              </div>
            </button>
          ))}
          {c.total > c.areas.length && <p className="px-1.5 py-1 text-muted">+{c.total - c.areas.length} smaller ones not listed.</p>}
        </div>
      )}
    </div>
  )
}
