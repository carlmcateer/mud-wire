import { Layers3 } from 'lucide-react'
import { customOf, reshape, symmetrize } from '../core/loft'
import type { LoftContinuity, LoftData, LoftShape, LoftSymmetry } from '../core/types'
import { useStore } from '../state/store'
import { Check, NumberField, Row, Section, Segmented } from './controls'
import { HelpTip } from './HelpCard'

type ShapeKind = LoftShape['kind']

/** Form tab, non-planar loft: smoothness, the section list, and the picked section's shape, tilt and wave. */
export function LoftPanel({ loft }: { loft: LoftData }) {
  const sel = Math.min(useStore((s) => s.loftSel), loft.sections.length - 1)
  const { setLoft, setLoftSel, updateSection } = useStore.getState()
  const sec = loft.sections[sel]
  const shape = sec.shape
  const flat = sel === 0
  const setShape = (next: LoftShape) => updateSection(sel, reshape(sec, next, loft.continuity))
  /** Turn symmetry on, off or change it: the points are rebuilt from the first slice and copied round. */
  const setSymmetry = (sym: LoftSymmetry | undefined) => {
    const s = sym && (sym.order > 1 || sym.mirror) ? sym : undefined
    if (!s) return updateSection(sel, { symmetry: undefined })
    const points = symmetrize(sec.points, s)
    const same = points.length === sec.points.length && points.every((q, i) => Math.hypot(q.x - sec.points[i].x, q.y - sec.points[i].y) < 0.05 && q.dz === sec.points[i].dz)
    updateSection(sel, { symmetry: s, points, ...(same ? {} : { shape: customOf(sec) }) })
  }
  // A custom section has no size of its own: switching back to a shape starts from its current extent.
  const extent = () => {
    const xs = sec.points.map((q) => q.x)
    const ys = sec.points.map((q) => q.y)
    return { w: Math.round(Math.max(...xs) - Math.min(...xs)) || 100, d: Math.round(Math.max(...ys) - Math.min(...ys)) || 100 }
  }
  const pickKind = (kind: ShapeKind) => {
    if (kind === shape.kind || kind === 'custom') return
    const base = shape.kind === 'custom' ? { ...extent(), rotate: 0 } : { w: shape.w, d: shape.d, rotate: shape.rotate }
    if (kind === 'ellipse') setShape({ kind, ...base })
    else if (kind === 'polygon') setShape({ kind, sides: 6, rounding: 0.3, ...base })
    else setShape({ kind, power: 4, ...base })
  }
  return (
    <>
      <Section title="Non-planar loft" icon={<Layers3 size={15} />} help="start.loft">
        <p className="rounded-lg bg-accent-soft p-2.5 text-[11px] leading-snug text-fg">
          Experimental. Edit the sections in the Profile view; the toolpath heatmap shows layer thickness.
        </p>
        <Row label="Smoothness" help="loft.continuity">
          <Segmented<`${LoftContinuity}`>
            size="sm"
            value={`${loft.continuity}`}
            onChange={(v) => {
              const continuity = Number(v) as LoftContinuity
              // Shapes are refitted to their size at the new degree.
              setLoft({ continuity, sections: loft.sections.map((s) => reshape(s, s.shape, continuity)) })
            }}
            options={[
              { value: '1', label: 'G1', title: 'Tangent-smooth' },
              { value: '2', label: 'G2', title: 'Curvature-smooth' },
              { value: '3', label: 'G3', title: 'Smoother still (needs 5+ sections for full effect)' },
            ]}
          />
        </Row>
        <Row label="Section" help="loft.sections">
          <div className="flex flex-wrap gap-1">
            {loft.sections.map((s, i) => (
              <button
                key={i}
                type="button"
                title={`${Math.round(s.z)} mm`}
                onClick={() => setLoftSel(i)}
                className={`min-w-7 rounded-md border px-1.5 py-0.5 text-xs ${i === sel ? 'border-accent bg-accent-soft text-accent' : 'border-line hover:border-muted'}`}
              >
                {i + 1}
              </button>
            ))}
          </div>
        </Row>
      </Section>

      <Section title={`Section ${sel + 1}`} icon={<Layers3 size={15} />} help="loft.shape">
        <NumberField
          label="Height"
          help="loft.sections"
          unit="mm"
          value={Math.round(sec.z)}
          min={0}
          max={2000}
          disabled={flat}
          slider={false}
          hint={flat ? 'The bottom section sits on the bed.' : 'Between its neighbours, at least 10 mm from each.'}
          onChange={(v) => {
            const lo = loft.sections[sel - 1].z + 10
            const next = loft.sections[sel + 1]
            updateSection(sel, { z: Math.min(Math.max(v, lo), next ? next.z - 10 : 5000) })
          }}
        />
        <div>
          <HelpTip id="loft.shape" className="mb-1.5"><span className="text-xs text-muted">Shape</span></HelpTip>
          <Segmented<ShapeKind>
            size="sm"
            value={shape.kind}
            onChange={pickKind}
            options={[
              { value: 'ellipse', label: 'Ellipse' },
              { value: 'polygon', label: 'Polygon' },
              { value: 'squircle', label: 'Squircle' },
              { value: 'custom', label: 'Custom', disabled: shape.kind !== 'custom', title: 'Drag a point in the top view to make a custom shape' },
            ]}
          />
        </div>
        {shape.kind !== 'custom' && (
          <>
            <NumberField label="Width" unit="mm" value={Math.round(shape.w)} min={10} max={500} onChange={(v) => setShape({ ...shape, w: v })} />
            <NumberField label="Depth" unit="mm" value={Math.round(shape.d)} min={10} max={500} onChange={(v) => setShape({ ...shape, d: v })} />
            {shape.kind === 'polygon' && (
              <>
                <NumberField label="Sides" value={shape.sides} min={3} max={12} onChange={(v) => setShape({ ...shape, sides: Math.round(v) })} />
                <NumberField label="Corner rounding" unit="%" value={Math.round(shape.rounding * 100)} min={0} max={100} step={5} onChange={(v) => setShape({ ...shape, rounding: v / 100 })} />
              </>
            )}
            {shape.kind === 'squircle' && (
              <NumberField label="Squareness" value={shape.power} min={2} max={12} step={0.5} hint="2 is an ellipse; higher is squarer." onChange={(v) => setShape({ ...shape, power: v })} />
            )}
            <NumberField label="Rotation" unit="°" value={shape.rotate} min={-180} max={180} step={5} onChange={(v) => setShape({ ...shape, rotate: v })} />
          </>
        )}
        {shape.kind === 'custom' && <p className="text-[11px] leading-snug text-muted">{sec.points.length} control points, edited in the top view. Reset shape (top view) puts them back on the shape they came from.</p>}
        <Check
          label="Symmetric points"
          help="loft.symmetry"
          checked={!!sec.symmetry}
          onChange={(on) => setSymmetry(on ? { order: 2, mirror: true } : undefined)}
        />
        {sec.symmetry && (
          <>
            <NumberField
              label="Repeats round"
              help="loft.symmetry"
              value={sec.symmetry.order}
              min={1}
              max={12}
              hint="Copies round the vase; moving a point moves them all, in plan and in height."
              onChange={(v) => setSymmetry({ ...sec.symmetry!, order: Math.round(v) })}
            />
            <Check label="Mirror each repeat" help="loft.symmetry" checked={sec.symmetry.mirror} onChange={(mirror) => setSymmetry({ ...sec.symmetry!, mirror })} />
          </>
        )}
      </Section>

      <Section title="Height offsets" icon={<Layers3 size={15} />} help="loft.wave" disabled={flat} note={flat ? 'The bottom section stays flat on the bed.' : undefined}>
        <NumberField label="Tilt" help="loft.tilt" unit="°" value={sec.tilt.deg} min={-45} max={45} step={1} disabled={flat} onChange={(v) => updateSection(sel, { tilt: { ...sec.tilt, deg: v } })} />
        <NumberField label="Tilt towards" help="loft.tilt" unit="°" value={sec.tilt.dir} min={0} max={360} step={15} disabled={flat || sec.tilt.deg === 0} hint="0° is +X (right in the top view), 90° is +Y." onChange={(v) => updateSection(sel, { tilt: { ...sec.tilt, dir: v } })} />
        <NumberField label="Wave amplitude" help="loft.wave" unit="mm" value={sec.wave.amp} min={0} max={60} step={0.5} disabled={flat} onChange={(v) => updateSection(sel, { wave: { ...sec.wave, amp: v } })} />
        <NumberField label="Waves round" help="loft.wave" value={sec.wave.count} min={1} max={12} disabled={flat || sec.wave.amp === 0} hint="2 makes a saddle." onChange={(v) => updateSection(sel, { wave: { ...sec.wave, count: Math.round(v) } })} />
        <NumberField label="Wave turn" help="loft.wave" unit="°" value={sec.wave.phase} min={0} max={360} step={5} disabled={flat || sec.wave.amp === 0} hint="Where the first crest is." onChange={(v) => updateSection(sel, { wave: { ...sec.wave, phase: v } })} />
      </Section>
    </>
  )
}
