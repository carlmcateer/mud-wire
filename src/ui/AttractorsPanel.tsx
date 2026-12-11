import { Crosshair, Minus, Plus, Trash2 } from 'lucide-react'
import { MAX_ATTRACTORS } from '../core/defaults'
import type { Attractor } from '../core/types'
import { useStore } from '../state/store'
import { Adv, Button, NumberField, Row, Section, Segmented } from './controls'

/** Grow attractors are drawn in the accent orange, fade attractors in blue. */
export const ATTRACTOR_COLORS = { grow: '#f97316', fade: '#3b82f6' } as const

/** Texture tab: points and planes that grow or fade the texture near them. */
export function AttractorsPanel({ height, maxR }: { height: number; maxR: number }) {
  const tex = useStore((s) => s.project.design.texture)
  const selectedId = useStore((s) => s.selectedAttractor)
  const { addAttractor, updateAttractor, removeAttractor, setSelectedAttractor, updateTexture, setView } = useStore.getState()
  const list = tex.attractors
  const full = list.length >= MAX_ATTRACTORS
  const off = tex.type === 'none'
  const anyGrow = list.some((a) => a.effect === 'grow')

  const add = (kind: Attractor['kind']) => {
    const r = Math.round(maxR)
    const z = Math.round(height / 2)
    addAttractor(
      kind === 'point'
        ? { kind, x: r, z, x2: r + 60, z2: z, angle: 0, radius: Math.max(20, Math.round(height / 5)), effect: 'grow', strength: 100 }
        : { kind, x: -r - 30, z, x2: r + 30, z2: z, angle: 0, radius: Math.max(15, Math.round(height / 8)), effect: 'grow', strength: 100 },
    )
    setView('profile')
  }

  return (
    <Section
      title="Attractors"
      icon={<Crosshair size={15} />}
      help="attractor.point"
      disabled={off}
      note={off ? 'Pick a texture first — attractors grow or fade it near them.' : undefined}
    >
      <p className="text-[11px] leading-snug text-muted">
        Points and planes placed in the Profile view. <b>Grow</b> brings the texture out near them, <b>Fade</b> smooths it away. A plane is
        the line you draw, running straight through the vase.
      </p>
      <div className="flex gap-1.5">
        <Button variant="ghost" className="flex-1 !py-1 text-xs" disabled={full} onClick={() => add('point')} help="attractor.point">
          <Plus size={13} /> Point
        </Button>
        <Button variant="ghost" className="flex-1 !py-1 text-xs" disabled={full} onClick={() => add('plane')} help="attractor.plane">
          <Minus size={13} /> Plane
        </Button>
      </div>
      {list.length > 0 && (
        <div className="space-y-1.5">
          {list.map((a, i) => {
            const isSel = a.id === selectedId
            return (
              <div key={a.id} className={`rounded-lg border ${isSel ? 'border-accent bg-panel-2/60' : 'border-line'}`}>
                <button
                  type="button"
                  className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs"
                  onClick={() => setSelectedAttractor(isSel ? null : a.id)}
                >
                  <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: ATTRACTOR_COLORS[a.effect] }} />
                  <span className="font-medium">
                    {a.kind === 'point' ? 'Point' : 'Plane'} {i + 1}
                  </span>
                  <span className="text-muted">
                    {a.effect === 'grow' ? 'grow' : 'fade'} · {Math.round(a.radius)} mm{a.angle ? ` · @ ${Math.round(a.angle)}°` : ''}
                  </span>
                </button>
                {isSel && (
                  <div className="space-y-3 border-t border-line px-2.5 pb-2.5 pt-2">
                    <Row label="Effect" help="attractor.effect">
                      <Segmented
                        size="sm"
                        value={a.effect}
                        onChange={(v) => updateAttractor(a.id, { effect: v })}
                        options={[
                          { value: 'grow', label: 'Grow', title: 'Texture comes out near this attractor' },
                          { value: 'fade', label: 'Fade', title: 'Texture smooths away near this attractor' },
                        ]}
                      />
                    </Row>
                    <NumberField label="Reach" help="attractor.reach" unit="mm" value={a.radius} min={2} max={400} step={1} onChange={(v) => updateAttractor(a.id, { radius: v })}
                      hint="How far its influence spreads; it eases off smoothly to nothing at this distance." />
                    <NumberField label="Strength" help="attractor.strength" unit="%" value={a.strength} min={0} max={100} step={1} onChange={(v) => updateAttractor(a.id, { strength: v })} />
                    <Adv inUse={a.angle !== 0}>
                    <NumberField label="Around the vase" help="attractor.angle" unit="°" value={a.angle} min={-180} max={180} step={5} onChange={(v) => updateAttractor(a.id, { angle: v })}
                      hint="Turns the attractor about the vase axis. 0° is the side facing you in the Profile view." />
                    </Adv>
                    {a.kind === 'point' ? (
                      <Adv>
                        <NumberField label="Height" help="attractor.position" unit="mm" value={a.z} min={-50} max={height + 50} step={1} slider={false} onChange={(v) => updateAttractor(a.id, { z: v })} />
                        <NumberField label="From axis" help="attractor.position" unit="mm" value={a.x} min={-maxR - 100} max={maxR + 100} step={1} slider={false}
                          onChange={(v) => updateAttractor(a.id, { x: v })} />
                      </Adv>
                    ) : (
                      <p className="text-[11px] leading-snug text-muted">Drag the two ends of the line in the Profile view to tilt or move the plane.</p>
                    )}
                    <button
                      type="button"
                      className="flex items-center gap-1 text-[11px] text-muted hover:text-danger"
                      onClick={() => removeAttractor(a.id)}
                    >
                      <Trash2 size={12} /> Remove
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
      {anyGrow && (
        <NumberField
          label="Away from grow attractors"
          help="attractor.outside"
          unit="%"
          value={tex.attractorOutside}
          min={0}
          max={100}
          step={1}
          onChange={(v) => updateTexture({ attractorOutside: v })}
          hint="Texture strength far from every grow attractor. 0 = texture only near them."
        />
      )}
    </Section>
  )
}
