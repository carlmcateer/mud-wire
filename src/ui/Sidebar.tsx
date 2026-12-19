import { Download, Flame, FileArchive, FileText, Route, Cylinder } from 'lucide-react'
import { Layers, Layers3, Printer, Settings2, Spline, Waves, Plus, Trash2, Ruler, CircleDot, FolderOpen, Save, Upload, X, Shapes, Box, RotateCw, Link, Unlink, ClipboardCheck, FileDown, Clapperboard, AlertTriangle, OctagonAlert, Loader2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { ACCEPT, pickFile, saveSession } from './files'
import { PRESETS, DEFAULT_END_GCODE, DEFAULT_START_GCODE, NOZZLE_PRESETS, defaultDesign, defaultPrint, nozzlePreset } from '../core/defaults'
import { makeSurface } from '../core/surface'
import type { Toolpath } from '../core/toolpath'
import type { Project } from '../core/types'
import { summaryRows } from '../io/summary'
import { PRINTERS, getPrinter } from '../core/printers'
import { buildProfile } from '../core/profile'
import { useMemo, useState } from 'react'
import { TEXTURES } from '../core/textures'
import { useStore, type SidebarTab } from '../state/store'
import { Adv, Button, Check, ComingSoon, NumberField, Row, Section, Segmented, useAdvanced } from './controls'
import { AttractorsPanel } from './AttractorsPanel'
import { LoftPanel } from './LoftPanel'
import { scaleLoft } from '../core/loft'
import { HelpInfo, HelpTip, helpHover } from './HelpCard'
import type { HelpId } from '../help/topics'
import { VideoPanel } from './VideoPanel'
import type { ExportSize } from '../io/exports'
import { downloadAll, downloadModelStl, downloadPdf, downloadPreviewStl, downloadToolpathDxf, exportGcode } from './downloads'
import { TEXTURE_IMAGE_ACCEPT, loadTextureImage, textureImageUrl } from '../io/textureImage'

export function Sidebar({ tp }: { tp: Toolpath }) {
  const project = useStore((s) => s.project)
  const selected = useStore((s) => s.selected)
  const { updateDesign, updatePrint, updateTexture, updateTwist, setPoints, movePoint, deletePoint, addPoint, setSelected } = useStore.getState()
  const { design, print } = project
  const printer = getPrinter(design.printerId)
  const pts = design.points
  const height = Math.max(...pts.map((p) => p.z))
  const maxR = useMemo(() => buildProfile(pts, 300).maxR, [pts])
  const sel = selected !== null && selected < pts.length ? pts[selected] : null
  const tex = design.texture

  // Reference values for Simple mode: an expert control that differs from these is "in use" and stays visible.
  const advanced = useAdvanced()
  const ref = { ...defaultPrint(), ...nozzlePreset(print.nozzle) }
  const texRef = defaultDesign().texture
  const pprWarning = tp.warnings.some((w) => w.text.includes('points per'))
  const tab = useStore((s) => s.sidebarTab)
  const setSidebarTab = useStore((s) => s.setSidebarTab)
  const meshMode = design.source === 'mesh'
  const loftMode = design.source === 'loft' && !!design.loft
  const aspectLock = useStore((s) => s.aspectLock)
  const setAspectLock = useStore((s) => s.setAspectLock)
  const bubbleLock = useStore((s) => s.bubbleLock)
  const setBubbleLock = useStore((s) => s.setBubbleLock)
  /** Bubble size: with the lock on, the other side follows to keep the width-to-height ratio. */
  const bubbleSize = (side: 'w' | 'h', v: number) => {
    const clampB = (x: number) => Math.min(100, Math.max(4, Math.round(x * 10) / 10))
    if (!bubbleLock || v <= 0) return updateTexture(side === 'w' ? { bubbleWidth: v } : { bubbleHeight: v })
    const ratio = tex.bubbleHeight / tex.bubbleWidth
    updateTexture(side === 'w' ? { bubbleWidth: v, bubbleHeight: clampB(v * ratio) } : { bubbleHeight: v, bubbleWidth: clampB(v / ratio) })
  }
  const surface = useMemo(() => makeSurface(project), [project])
  const shrinkScale = surface.scale
  // Fired (design) size: the profile's, or the imported mesh's.
  const fired = meshMode || loftMode ? { h: surface.height / shrinkScale, d: (2 * surface.maxR) / shrinkScale } : { h: height, d: maxR * 2 }
  /** Scale the form: fz on height, fr on radius. */
  const resize = (fz: number, fr: number) => {
    if (meshMode && design.mesh) {
      updateDesign({ mesh: { ...design.mesh, height: design.mesh.height * fz, scaleR: (design.mesh.scaleR ?? 1) * fr } })
      return
    }
    if (loftMode && design.loft) {
      useStore.getState().setLoft(scaleLoft(design.loft, fz, fr))
      return
    }
    setPoints(pts.map((p) => ({ ...p, z: p.z * fz, r: p.r * fr })))
  }

  return (
    <aside className="flex min-h-0 w-full flex-1 flex-col border-t border-line bg-panel md:h-full md:w-[300px] md:flex-none md:shrink-0 md:border-r md:border-t-0">
      <TabBar tab={tab} onChange={setSidebarTab} />
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
      {tab === 'start' && (
        <>
      <Section title="Session" icon={<Save size={15} />} help="start.session">
        <div className="grid grid-cols-2 gap-1.5">
          <Button onClick={saveSession} title="Save session (.mudwire)">
            <Save size={14} /> Save
          </Button>
          <Button onClick={() => pickFile(ACCEPT.session)} title="Open a .mudwire session">
            <FolderOpen size={14} /> Open…
          </Button>
        </div>
      </Section>

      <Section title="Form from" icon={<Shapes size={15} />} help="start.revolve">
        <div className="space-y-1.5">
          <SourceCard
            active={design.source === 'revolve'}
            icon={<RotateCw size={15} />}
            title="Revolved profile"
            help="start.revolve"
            detail="Edit the curve in the Profile view"
            onSelect={() => useStore.getState().setSource('revolve')}
          />
          <Adv inUse={design.source === 'section'}>
          <SourceCard
            active={design.source === 'section'}
            icon={<Shapes size={15} />}
            title="Extruded section"
            help="start.section"
            detail={design.section ? design.section.name : 'Upload an SVG or DXF outline'}
            hasFile={!!design.section}
            onSelect={() => (design.section ? useStore.getState().setSource('section') : pickFile(ACCEPT.section))}
            onUpload={() => pickFile(ACCEPT.section)}
            onRemove={() => useStore.getState().setSection(null)}
          />
          </Adv>
          <Adv inUse={design.source === 'mesh'}>
          <SourceCard
            active={design.source === 'mesh'}
            icon={<Box size={15} />}
            title="Imported mesh"
            help="start.mesh"
            detail={design.mesh ? `${design.mesh.name} · ${design.mesh.height.toFixed(0)} mm tall` : 'Upload an STL or STEP surface'}
            hasFile={!!design.mesh}
            onSelect={() => (design.mesh ? useStore.getState().setSource('mesh') : pickFile(ACCEPT.mesh))}
            onUpload={() => pickFile(ACCEPT.mesh)}
            onRemove={() => useStore.getState().setMesh(null)}
          />
          </Adv>
          <Adv inUse={design.source === 'loft'}>
          <SourceCard
            active={design.source === 'loft'}
            icon={<Layers3 size={15} />}
            title="Non-planar loft · experimental"
            help="start.loft"
            detail={design.loft ? `${design.loft.sections.length} sections; layers tilt and vary` : 'Sections whose points move up and down'}
            onSelect={() => useStore.getState().setSource('loft')}
          />
          </Adv>
          <p className="pt-1 text-[11px] leading-snug text-muted">Tip: you can also drag files onto the window.</p>
        </div>
      </Section>

      <Section title="Printer" icon={<Printer size={15} />} help="start.printer">
        <select
          value={design.printerId}
          onChange={(e) => updateDesign({ printerId: e.target.value })}
          className="w-full rounded-lg border border-line bg-panel-2 px-2.5 py-1.5 text-[13px] outline-none focus:border-accent"
        >
          {PRINTERS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <p className="text-[11px] text-muted">
          Build volume Ø{printer.diameter} × {printer.height} mm
        </p>
      </Section>

        </>
      )}
      {tab === 'form' && (
        <>
      <Section title="Size" icon={<Ruler size={15} />} help="form.height">
        <NumberField
          label="Height"
          help="form.height"
          unit="mm"
          value={Math.round(fired.h)}
          min={20}
          max={printer.height}
          step={1}
          onChange={(v) => fired.h > 0 && v > 0 && resize(v / fired.h, aspectLock ? v / fired.h : 1)}
          hint={`Final size after firing. Printed ${Math.round(fired.h * shrinkScale)} mm tall with ${design.shrinkage}% shrinkage.`}
        />
        <button
          type="button"
          onClick={() => setAspectLock(!aspectLock)}
          aria-pressed={aspectLock}
          {...helpHover('form.lock')}
          className={`-my-1 flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[11px] ${aspectLock ? 'text-accent' : 'text-muted hover:text-fg'}`}
        >
          {aspectLock ? <Link size={13} /> : <Unlink size={13} />}
          {aspectLock ? 'Proportions locked' : 'Lock proportions'}
        </button>
        <NumberField
          label="Max diameter"
          help="form.diameter"
          unit="mm"
          value={Math.round(fired.d)}
          min={20}
          max={printer.diameter}
          step={1}
          onChange={(v) => fired.d > 0 && v > 0 && resize(aspectLock ? v / fired.d : 1, v / fired.d)}
          hint={`Final size after firing. Printed ${Math.round(fired.d * shrinkScale)} mm across.`}
        />
        <NumberField
          label="Shrinkage compensation"
          help="form.shrinkage"
          unit="%"
          value={design.shrinkage}
          min={0}
          max={20}
          step={0.5}
          hint="How much your clay shrinks from wet to fired. The print is scaled up so it fires to the size above."
          onChange={(v) => updateDesign({ shrinkage: v })}
        />
      </Section>

      {loftMode && design.loft ? (
        <LoftPanel loft={design.loft} />
      ) : (
        <>
      <Section
        title={design.source === 'section' ? 'Shape · guide curve' : 'Shape'}
        icon={<Spline size={15} />}
        disabled={meshMode}
        note={meshMode ? 'Using an imported mesh — its shape comes from the file. Size and shrinkage above still apply.' : undefined}
      >
        {design.source === 'section' && (
          <p className="rounded-lg bg-accent-soft p-2.5 text-[11px] leading-snug text-fg">
            The profile curve is the loft guide: at each height its radius sets the widest point of your section.
          </p>
        )}
        <div>
          <HelpTip id="form.presets" className="mb-1.5"><span className="text-xs text-muted">Start from a preset</span></HelpTip>
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPoints(p.points)}
                className="rounded-md border border-line px-2 py-1 text-xs hover:border-accent hover:text-accent"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
        <div className="rounded-lg border border-line bg-panel-2/60 p-3">
          <div className="mb-2 flex items-center justify-between">
            <HelpTip id="form.points">
              <span className="text-xs font-semibold">
                {sel ? `Control point ${selected! + 1} of ${pts.length}` : `${pts.length} control points`}
              </span>
            </HelpTip>
            <div className="flex gap-1">
              <Button
                variant="ghost"
                title="Add point"
                className="!px-1.5 !py-1"
                onClick={() => {
                  // Insert halfway along the longest span.
                  let best = 0
                  let bestLen = -1
                  for (let i = 0; i < pts.length - 1; i++) {
                    const l = Math.hypot(pts[i + 1].z - pts[i].z, pts[i + 1].r - pts[i].r)
                    if (l > bestLen) (bestLen = l), (best = i)
                  }
                  addPoint({ z: (pts[best].z + pts[best + 1].z) / 2, r: (pts[best].r + pts[best + 1].r) / 2 })
                }}
              >
                <Plus size={14} />
              </Button>
              <Button
                variant="ghost"
                title="Delete selected point"
                className="!px-1.5 !py-1"
                disabled={!sel || pts.length <= 2}
                onClick={() => selected !== null && deletePoint(selected)}
              >
                <Trash2 size={14} />
              </Button>
            </div>
          </div>
          {sel ? (
            <div className="space-y-3">
              <NumberField label="Height (Z)" unit="mm" value={sel.z} min={0} max={printer.height} step={0.5} slider={false} disabled={selected === 0}
                onChange={(v) => movePoint(selected!, { z: v })} />
              <NumberField label="Radius" unit="mm" value={sel.r} min={1} max={printer.diameter / 2} step={0.5} slider={false}
                onChange={(v) => movePoint(selected!, { r: v })} />
              <Adv inUse={sel.w !== 1}>
                <NumberField label="Weight" help="form.weight" value={sel.w} min={0.1} max={5} step={0.1}
                  hint="Higher weight pulls the curve towards this point."
                  onChange={(v) => movePoint(selected!, { w: v })} />
              </Adv>
              <button type="button" className="text-[11px] text-muted underline hover:text-fg" onClick={() => setSelected(null)}>
                Deselect
              </button>
            </div>
          ) : (
            <p className="text-[11px] leading-snug text-muted">
              Select a point in the Profile view to edit it. Drag to move, double-click the canvas to add, Delete to remove.
            </p>
          )}
        </div>

        <Adv>
          <Row label="Polygon sides / corner radius"><ComingSoon /></Row>
        </Adv>
      </Section>

      <Section title="Twist" icon={<RotateCw size={15} />} help="form.twist">
        <NumberField label="Total twist" help="form.twist" unit="°" value={design.twist.degrees} min={-360} max={360} step={5}
          onChange={(v) => updateTwist({ degrees: v })}
          hint={design.source === 'revolve'
            ? 'Turns the form and texture as it rises; negative turns the other way. A round profile only shows twist through its texture.'
            : 'Turns the form and texture as it rises; negative turns the other way.'} />
        <Adv inUse={design.twist.easing !== 'linear'}>
        <Row label="Build-up" help="form.twistEasing">
          <Segmented size="sm" value={design.twist.easing} onChange={(v) => updateTwist({ easing: v })}
            options={[
              { value: 'linear', label: 'Even', title: 'The same turn per layer all the way up' },
              { value: 'easeIn', label: 'In', title: 'Starts gently, turns most near the top' },
              { value: 'easeOut', label: 'Out', title: 'Turns most near the bottom, settles at the top' },
              { value: 'easeInOut', label: 'In-out', title: 'Gentle at both ends, most turn in the middle' },
            ]} />
        </Row>
        </Adv>
      </Section>

        </>
      )}
        </>
      )}
      {tab === 'texture' && (
        <>
      <Section title="Surface texture" icon={<Waves size={15} />} help="texture.waves">
        <div className="grid grid-cols-2 gap-1.5">
          {TEXTURES.filter((t) => advanced || t.id !== 'image' || tex.type === 'image').map((t) => (
            <button
              key={t.id}
              type="button"
              {...helpHover(`texture.${t.id}` as HelpId)}
              onClick={() => {
                if (t.id === tex.type) return
                // Alternative starts from WASP's own defaults: 3 mm, 18 cells, flipping every 3 layers.
                updateTexture(t.id === 'alternative' ? { type: t.id, amplitude: 3, count: 18, everyNLayers: 3 } : { type: t.id })
              }}
              className={`flex items-center justify-between gap-1 rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
                tex.type === t.id ? 'border-accent bg-accent-soft font-semibold text-accent' : 'border-line hover:border-muted'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {tex.type !== 'none' && (
          <>
            <p className="text-[11px] leading-snug text-muted">{TEXTURES.find((t) => t.id === tex.type)?.description}</p>
            {tex.type === 'image' && <TextureImagePicker />}
            <NumberField label="Amplitude" help="texture.amplitude" unit="mm" value={tex.amplitude} min={0} max={20} step={0.1} onChange={(v) => updateTexture({ amplitude: v })} />
            {(tex.type === 'waves' || tex.type === 'verticalWaves' || tex.type === 'alternative') && (
              <NumberField label={tex.type === 'alternative' ? 'Cells around' : 'Waves around'} help="texture.count" value={tex.count} min={1} max={80} step={1} onChange={(v) => updateTexture({ count: Math.round(v) })} />
            )}
            {(tex.type === 'verticalWaves' || tex.type === 'alternative') && (
              <>
                <NumberField label="Flip every N layers" help="texture.everyN" value={tex.everyNLayers} min={1} max={30} step={1} onChange={(v) => updateTexture({ everyNLayers: Math.max(1, Math.round(v)) })} />
                <Adv inUse={tex.startOffset !== texRef.startOffset}>
                  <NumberField label="Start offset" help="texture.startOffset" unit="layers" value={tex.startOffset} min={0} max={30} step={1} onChange={(v) => updateTexture({ startOffset: v })} />
                </Adv>
              </>
            )}
            {tex.type === 'bubbles' && (
              <>
                <NumberField label="Bubble width" help="texture.bubbleSize" unit="mm" value={tex.bubbleWidth} min={4} max={100} step={0.5} onChange={(v) => bubbleSize('w', v)}
                  hint="Rounded so a whole number of bubbles fits round the widest part of the vase." />
                <button
                  type="button"
                  onClick={() => setBubbleLock(!bubbleLock)}
                  aria-pressed={bubbleLock}
                  {...helpHover('texture.bubbleSize')}
                  className={`-my-1 flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[11px] ${bubbleLock ? 'text-accent' : 'text-muted hover:text-fg'}`}
                >
                  {bubbleLock ? <Link size={13} /> : <Unlink size={13} />}
                  {bubbleLock ? 'Proportions locked' : 'Lock proportions'}
                </button>
                <NumberField label="Bubble height" help="texture.bubbleSize" unit="mm" value={tex.bubbleHeight} min={4} max={100} step={0.5} onChange={(v) => bubbleSize('h', v)} />
              </>
            )}
            {tex.type === 'image' && (
              <>
                <Row label="Fit" help="texture.imageFit">
                  <Segmented size="sm" value={tex.imageFit} onChange={(v) => updateTexture({ imageFit: v })}
                    options={[{ value: 'wrap', label: 'Wrap', title: 'Stretch the picture once round the vase and over its height' }, { value: 'tile', label: 'Tile', title: 'Repeat tiles of a fixed width' }]} />
                </Row>
                {tex.imageFit === 'wrap' ? (
                  <NumberField label="Scale" help="texture.imageScale" unit="%" value={tex.imageScale} min={10} max={400} step={1} onChange={(v) => updateTexture({ imageScale: v })}
                    hint="100 % covers the whole vase once. Smaller repeats it (if Repeat is on)." />
                ) : (
                  <NumberField label="Tile width" help="texture.imageScale" unit="mm" value={tex.imageScale} min={10} max={400} step={1} onChange={(v) => updateTexture({ imageScale: v })}
                    hint="Rounded so whole tiles fit round the widest part. Height follows the picture's proportions." />
                )}
                <NumberField label="Horizontal position" help="texture.imagePosition" unit="%" value={tex.imageX} min={0} max={100} step={1} onChange={(v) => updateTexture({ imageX: v })} />
                <NumberField label="Vertical position" help="texture.imagePosition" unit="%" value={tex.imageY} min={0} max={100} step={1} onChange={(v) => updateTexture({ imageY: v })} />
                <Check label="Repeat horizontally" help="texture.imageRepeat" checked={tex.imageRepeatX} onChange={(v) => updateTexture({ imageRepeatX: v })} />
                <Check label="Repeat vertically" help="texture.imageRepeat" checked={tex.imageRepeatY} onChange={(v) => updateTexture({ imageRepeatY: v })} />
                <Check label="Invert (white pushes out)" help="texture.imageInvert" checked={tex.imageInvert} onChange={(v) => updateTexture({ imageInvert: v })} />
              </>
            )}
            <Adv inUse={tex.gradientStrength !== texRef.gradientStrength}>
            <div className="mt-1 border-t border-line pt-2 text-xs font-medium">Z gradient</div>
            <NumberField label="Strength" help="texture.gradientStrength" unit="%" value={tex.gradientStrength} min={0} max={100} step={1} onChange={(v) => updateTexture({ gradientStrength: v })}
              hint="0 = the same strength all the way up. Higher fades the texture away from the peak." />
            <NumberField label="Peak" help="texture.gradientPeak" unit="%" value={tex.gradientPeak} min={0} max={100} step={1} onChange={(v) => updateTexture({ gradientPeak: v })}
              hint="Where the texture is strongest: 0 bottom, 50 middle, 100 top." />
            </Adv>
          </>
        )}
        <Adv inUse={print.pointsPerRev !== ref.pointsPerRev || pprWarning}>
        <NumberField label="Points per revolution" help="texture.pointsPerRev" value={print.pointsPerRev} min={36} max={720} step={4} onChange={(v) => updatePrint({ pointsPerRev: Math.round(v) })}
          hint="Points around each lap of the wall. Fine textures need more (about 5 per wave)." />
        </Adv>
      </Section>
      {!loftMode && <AttractorsPanel height={fired.h} maxR={fired.d / 2} />}

        </>
      )}
      {tab === 'wall' && (
        <>
      <Section title="Slicing" icon={<Layers size={15} />} help="slice.nozzle">
        <div>
          <HelpTip id="slice.nozzle" className="mb-1"><span className="text-xs text-muted">Nozzle</span></HelpTip>
          <select
            value={print.nozzle}
            onChange={(e) => updatePrint(nozzlePreset(Number(e.target.value)))}
            aria-label="Nozzle"
            className="w-full rounded-lg border border-line bg-panel-2 px-2.5 py-1.5 text-[13px] outline-none focus:border-accent"
          >
            {!NOZZLE_PRESETS.some((q) => q.nozzle === print.nozzle) && <option value={print.nozzle}>{print.nozzle} mm</option>}
            {NOZZLE_PRESETS.map((q) => (
              <option key={q.nozzle} value={q.nozzle}>
                {q.nozzle} mm nozzle — {q.tested ? 'tested preset' : 'untested preset'}
              </option>
            ))}
          </select>
          <p className="mt-1.5 text-[11px] leading-snug text-muted">
            Picking a nozzle sets its layer heights, feedrate, flow, base flow and base line width. You can adjust them after.
          </p>
        </div>
        <Adv>
        <Row label="Toolpath" help="slice.mode">
          <Segmented
            size="sm"
            value={print.mode}
            onChange={(mode) => updatePrint({ mode })}
            options={[
              { value: 'spiral', label: 'Spiral' },
              { value: 'layers', label: <>Layers <ComingSoon /></>, disabled: true, title: 'Flat layers — coming soon' },
            ]}
          />
        </Row>
        </Adv>
        <NumberField label="Layer height" help="slice.layerHeight" unit="mm" value={print.layerHeight} min={0.5} max={8} step={0.1} onChange={(v) => updatePrint({ layerHeight: v })}
          hint={`${Math.round((print.layerHeight / print.nozzle) * 100)}% of nozzle diameter`} />
        <Adv inUse={print.firstLayerHeight !== ref.firstLayerHeight}>
        <NumberField label="First layer height" help="slice.firstLayer" unit="mm" value={print.firstLayerHeight} min={Math.max(0.3, Math.round(print.nozzle * 1) / 10)} max={Math.min(8, print.nozzle)} step={0.1}
          onChange={(v) => updatePrint({ firstLayerHeight: v })}
          hint={`${Math.round((print.firstLayerHeight / print.nozzle) * 100)}% of nozzle diameter — pressed thinner onto the bed so it sticks. Later layers stack ${print.layerHeight} mm on it.`} />
        </Adv>
        <Adv inUse={print.feedrate !== ref.feedrate}>
        <NumberField label="Feedrate" help="slice.feedrate" unit="mm/min" value={print.feedrate} min={100} max={5000} step={50} onChange={(v) => updatePrint({ feedrate: v })}
          hint={`${(print.feedrate / 60).toFixed(1)} mm/s`} />
        </Adv>
        {loftMode && (
          <>
            <Row label="Lap spacing" help="loft.spacing">
              <Segmented<'fit' | 'even'> size="sm" value={print.loftSpacing} onChange={(loftSpacing) => updatePrint({ loftSpacing })}
                options={[
                  { value: 'fit', label: 'Fit limits', title: 'Space each lap to balance its thin and thick sides, inside the layer limits' },
                  { value: 'even', label: 'Even', title: 'Climb the loft in equal steps' },
                ]} />
            </Row>
            <Check label="Steady clay flow" help="loft.steadyFlow" checked={print.steadyFlow} onChange={(steadyFlow) => updatePrint({ steadyFlow })} />
            {print.steadyFlow && (
              <>
                <NumberField label="Slowest feed" help="loft.steadyFlow" unit="%" value={print.minFeedPct} min={10} max={100} step={5} slider={false}
                  onChange={(v) => updatePrint({ minFeedPct: v })} hint={`${Math.round((print.feedrate * print.minFeedPct) / 100)} mm/min`} />
                <NumberField label="Fastest feed" help="loft.steadyFlow" unit="%" value={print.maxFeedPct} min={100} max={600} step={10} slider={false}
                  onChange={(v) => updatePrint({ maxFeedPct: v })} hint={`${Math.round((print.feedrate * print.maxFeedPct) / 100)} mm/min`} />
              </>
            )}
          </>
        )}
        <NumberField label="Flow" help="slice.flow" unit="×" value={print.flow} min={0.3} max={2} step={0.01} onChange={(v) => updatePrint({ flow: v })}
          hint={`${(print.extrusionK * print.layerHeight * print.nozzle * print.flow).toFixed(2)} E per mm of wall`} />
      </Section>

      <Section title="Advanced" icon={<Settings2 size={15} />} defaultOpen={false} help="slice.k"
        advanced={{ inUse: print.extrusionK !== ref.extrusionK || (loftMode && (print.maxSlope !== ref.maxSlope || print.minLayerPct !== ref.minLayerPct || print.maxLayerPct !== ref.maxLayerPct)) || print.travelFeedrate !== ref.travelFeedrate || print.tipDiameter !== ref.tipDiameter || print.tipLength !== ref.tipLength || print.coneAngle !== ref.coneAngle || print.bodyDiameter !== ref.bodyDiameter || print.collisionAllowance !== ref.collisionAllowance || print.originX !== 0 || print.originY !== 0
          || print.startGcode !== DEFAULT_START_GCODE || print.endGcode !== DEFAULT_END_GCODE }}>
        <NumberField label="Extrusion calibration (k)" help="slice.k" value={print.extrusionK} min={0.001} max={0.5} step={0.001} slider={false}
          onChange={(v) => updatePrint({ extrusionK: v })}
          hint={`E per mm = k × layer × nozzle × flow = ${(print.extrusionK * print.layerHeight * print.nozzle * print.flow).toFixed(3)}`} />
        <CalibrateFromPrinter k={print.extrusionK} onApply={(k) => updatePrint({ extrusionK: k })} />
        <a href={`${import.meta.env.BASE_URL}calibrate.html`} className="block text-xs font-medium text-accent hover:underline">
          Open the calibration kit →
        </a>
        <p className="-mt-2 text-[11px] leading-snug text-muted">Test prints to calibrate a nozzle's flow, feed rate and k.</p>
        {loftMode && (
          <NumberField label="Max tilt" help="loft.maxSlope" unit="°" value={print.maxSlope} min={1} max={60} step={1} slider={false}
            onChange={(v) => updatePrint({ maxSlope: v })} hint="Non-planar loft: warn when a lap tilts more than this." />
        )}
        {loftMode && (
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Thinnest layer" help="loft.layerLimits" unit="%" value={print.minLayerPct} min={5} max={95} step={5} slider={false}
              onChange={(v) => updatePrint({ minLayerPct: v })} hint={`= ${((print.minLayerPct / 100) * print.layerHeight).toFixed(1)} mm`} />
            <NumberField label="Thickest layer" help="loft.layerLimits" unit="%" value={print.maxLayerPct} min={105} max={400} step={5} slider={false}
              onChange={(v) => updatePrint({ maxLayerPct: v })} hint={`= ${((print.maxLayerPct / 100) * print.layerHeight).toFixed(1)} mm`} />
          </div>
        )}
        <div>
          <HelpTip id="nozzle.shape" className="mb-1.5"><span className="text-xs text-muted">Nozzle shape (collision check)</span></HelpTip>
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Tip Ø" help="nozzle.shape" unit="mm" value={print.tipDiameter} min={print.nozzle + 0.5} max={80} step={0.5} slider={false} onChange={(v) => updatePrint({ tipDiameter: v })} />
            <NumberField label="Tip length" help="nozzle.shape" unit="mm" value={print.tipLength} min={0} max={150} step={1} slider={false} onChange={(v) => updatePrint({ tipLength: v })} />
            <NumberField label="Cone angle" help="nozzle.shape" unit="°" value={print.coneAngle} min={5} max={89} step={1} slider={false} onChange={(v) => updatePrint({ coneAngle: v })} />
            <NumberField label="Body Ø" help="nozzle.shape" unit="mm" value={print.bodyDiameter} min={print.tipDiameter} max={250} step={1} slider={false} onChange={(v) => updatePrint({ bodyDiameter: v })} />
          </div>
        </div>
        <NumberField label="Collision allowance" help="nozzle.shape" unit="mm" value={print.collisionAllowance} min={0} max={10} step={0.1} slider={false}
          onChange={(v) => updatePrint({ collisionAllowance: v })} hint="How far the nozzle may press into soft clay before it counts as a collision." />
        <NumberField label="Travel feedrate" help="slice.travel" unit="mm/min" value={print.travelFeedrate} min={300} max={9000} step={100} slider={false} onChange={(v) => updatePrint({ travelFeedrate: v })} />
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Origin X" help="slice.origin" unit="mm" value={print.originX} min={-200} max={200} step={1} slider={false} onChange={(v) => updatePrint({ originX: v })} />
          <NumberField label="Origin Y" help="slice.origin" unit="mm" value={print.originY} min={-200} max={200} step={1} slider={false} onChange={(v) => updatePrint({ originY: v })} />
        </div>
        <GcodeBox label="Start G-code" value={print.startGcode} onChange={(startGcode) => updatePrint({ startGcode })} onReset={() => updatePrint({ startGcode: DEFAULT_START_GCODE })} />
        <GcodeBox label="End G-code" value={print.endGcode} onChange={(endGcode) => updatePrint({ endGcode })} onReset={() => updatePrint({ endGcode: DEFAULT_END_GCODE })} />
        <Button className="w-full" onClick={() => updatePrint(defaultPrint())} help="slice.reset">
          <Ruler size={14} /> Reset slicing settings
        </Button>
      </Section>

        </>
      )}
      {tab === 'base' && (
        <>
      <Section title="Base" icon={<CircleDot size={15} />} help="base.layers">
        <NumberField label="Solid base layers" help="base.layers" value={print.baseLayers} min={0} max={8} step={1} onChange={(v) => updatePrint({ baseLayers: Math.round(v) })}
          hint={print.baseLayers === 0 ? 'Open bottom — wall only.' : 'Rings tween from a centre circle out to the wall\'s shape and texture, joined by short bridges.'} />
        <Adv inUse={print.baseFlow !== ref.baseFlow}>
        <NumberField label="Base flow" help="base.flow" unit="×" value={print.baseFlow} min={0.3} max={2} step={0.01} disabled={print.baseLayers === 0} onChange={(v) => updatePrint({ baseFlow: v })}
          hint="Extra flow on the base lines only. 1.0 printed well with the 8 mm nozzle." />
        </Adv>
        <Adv inUse={print.basePattern !== ref.basePattern}>
        <Row label="Pattern" help="base.pattern">
          <Segmented
            size="sm"
            value={print.basePattern}
            onChange={(basePattern) => updatePrint({ basePattern })}
            options={[
              { value: 'concentric', label: 'Rings', title: 'Every base layer is concentric rings' },
              { value: 'alternate', label: 'Rings + lines', title: 'Alternate ring layers with back-and-forth line layers inside one perimeter' },
            ]}
          />
        </Row>
        </Adv>
        <Row label="Base size" help="base.size">
          <Segmented
            size="sm"
            value={print.baseMode}
            onChange={(baseMode) => updatePrint({ baseMode })}
            options={[
              { value: 'oversized', label: 'Oversized', title: 'Print the base wider than the vase and trim it back' },
              { value: 'fitted', label: 'Fitted', title: 'Base edge sits exactly under the wall' },
            ]}
          />
        </Row>
        {print.baseMode === 'oversized' ? (
          <Adv inUse={print.baseMargin !== ref.baseMargin}>
          <NumberField label="Extra past the wall" help="base.margin" unit="mm" value={print.baseMargin} min={0} max={60} step={1} disabled={print.baseLayers === 0}
            onChange={(v) => updatePrint({ baseMargin: v })} hint="Trim back to the wall line while the clay is leather-hard." />
          </Adv>
        ) : (
          <p className="text-[11px] leading-snug text-muted">Each base layer follows the profile at its own height, so the base continues the shape of the vase.</p>
        )}
      </Section>

      <Section title="Advanced" icon={<Settings2 size={15} />} defaultOpen={false} help="base.lineWidth" advanced={{ inUse: print.baseSpacing !== ref.baseSpacing }}>
        <NumberField label="Line width" help="base.lineWidth" unit="mm" value={print.baseSpacing} min={1} max={20} step={0.1} disabled={print.baseLayers === 0} onChange={(v) => updatePrint({ baseSpacing: v })}
          hint={`Distance between base lines. Set to the nozzle (${print.nozzle} mm) when you pick a nozzle.`} />
      </Section>

        </>
      )}
      {tab === 'review' && <ReviewTab project={project} tp={tp} />}
      <p className="px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 text-[11px] leading-snug text-muted">
        Everything runs locally in your browser — nothing is uploaded. Your work is saved automatically on this device.
      </p>
      </div>
    </aside>
  )
}

const TABS: { id: SidebarTab; label: string; icon: ReactNode }[] = [
  { id: 'start', label: 'Start', icon: <FolderOpen size={16} /> },
  { id: 'form', label: 'Form', icon: <Spline size={16} /> },
  { id: 'texture', label: 'Texture', icon: <Waves size={16} /> },
  { id: 'wall', label: 'Slice', icon: <Layers size={16} /> },
  { id: 'base', label: 'Base', icon: <CircleDot size={16} /> },
  { id: 'review', label: 'Review', icon: <ClipboardCheck size={16} /> },
]

function TabBar({ tab, onChange }: { tab: SidebarTab; onChange: (t: SidebarTab) => void }) {
  return (
    <div role="tablist" aria-label="Settings" className="grid shrink-0 grid-cols-6 border-b border-line bg-panel">
      {TABS.map((t) => {
        const active = tab === t.id
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.id)}
            className={`relative flex flex-col items-center gap-1 px-0.5 pb-2 pt-2.5 text-[11px] leading-none transition ${
              active ? 'font-semibold text-accent' : 'text-muted hover:text-fg'
            }`}
          >
            {t.icon}
            <span className="whitespace-nowrap">{t.label}</span>
            {active && <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-accent" />}
          </button>
        )
      })}
    </div>
  )
}

function ReviewTab({ project, tp }: { project: Project; tp: Toolpath }) {
  const showcase = useStore((s) => s.showcase)
  const setShowcase = useStore((s) => s.setShowcase)
  const heat = useStore((s) => s.flowHeatmap)
  const setHeat = useStore((s) => s.setFlowHeatmap)
  const notify = useStore((s) => s.notify)
  const [size, setSize] = useState<ExportSize>('printed')
  const [working, setWorking] = useState<string | null>(null)
  const rows = summaryRows(project, tp)
  const fired = (1 - project.design.shrinkage / 100).toFixed(2)
  /** Run one export: one at a time, with a spinner on its button and errors as a notice. */
  const run = (id: string, what: string, fn: () => unknown) => async () => {
    setWorking(id)
    // Let the spinner paint before the (synchronous) geometry work starts.
    await new Promise((r) => setTimeout(r, 30))
    try {
      await fn()
    } catch (err) {
      notify({ kind: 'error', text: `Could not make the ${what}: ${err instanceof Error ? err.message : String(err)}` })
    } finally {
      setWorking(null)
    }
  }
  const DL = ({ id, what, icon, label, fn, help }: { id: string; what: string; icon: ReactNode; label: string; fn: () => unknown; help?: HelpId }) => (
    <Button className="w-full justify-start" disabled={working !== null || tp.count < 2} onClick={run(id, what, fn)} help={help}>
      {working === id ? <Loader2 size={14} className="animate-spin" /> : icon} {label}
    </Button>
  )
  return (
    <>
      <Section title="Summary" icon={<ClipboardCheck size={15} />} help="review.summary">
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-[12px]">
          {rows.map(([k, v, strong]) => (
            <div key={k} className="contents">
              <dt className="text-muted">{k}</dt>
              <dd className={`text-right tabular-nums ${strong ? 'font-semibold text-accent' : 'font-medium'}`}>{v}</dd>
            </div>
          ))}
        </dl>
        {tp.warnings.length === 0 ? (
          <p className="text-[11px] text-muted">No warnings — ready to print.</p>
        ) : (
          <div className="space-y-1.5">
            {tp.warnings.map((w, i) => (
              <div key={i} className={`flex gap-2 rounded-lg border p-2 text-[11px] leading-snug ${w.level === 'error' ? 'border-danger/50 text-danger' : 'border-warn/50 text-warn'}`}>
                {w.level === 'error' ? <OctagonAlert size={14} className="mt-px shrink-0" /> : <AlertTriangle size={14} className="mt-px shrink-0" />}
                <span>{w.text}</span>
              </div>
            ))}
          </div>
        )}
      </Section>
      <Section title="Inspect" icon={<Flame size={15} />} help="review.heatmap" advanced={{ inUse: heat }}>
        <Button className="w-full" variant={heat ? 'primary' : undefined} onClick={() => setHeat(!heat)} help="review.heatmap">
          <Flame size={14} /> {heat ? 'Hide flow heatmap' : 'Show flow heatmap'}
        </Button>
        <p className="text-[11px] leading-snug text-muted">
          Colours the Toolpath and Preview views by flow compared with a normal wall bead: blue is less clay, green normal, red more. Shows the base flow, the thin first layer and the wall's start ramp and rim taper.
        </p>
      </Section>
      <Section title="Download" icon={<Download size={15} />} help="review.gcode">
        <Adv>
        <Row label="Model size" help="review.modelSize">
          <Segmented size="sm" value={size} onChange={setSize}
            options={[
              { value: 'printed', label: 'Printed', title: 'Shrinkage-adjusted: the size the printer lays down' },
              { value: 'fired', label: 'Fired', title: 'Final size after drying and firing' },
            ]} />
        </Row>
        <p className="text-[11px] leading-snug text-muted">
          {size === 'printed' ? `DXF and STLs at the printed size (${project.design.shrinkage}% larger allowance). G-code is always printed size.` : `DXF and STLs at the fired size (× ${fired} of printed). G-code is always printed size.`}
        </p>
        </Adv>
        <DL id="gcode" what="G-code" icon={<FileDown size={14} />} label="G-code" fn={exportGcode} help="review.gcode" />
        <Adv>
        <DL id="dxf" what="DXF" icon={<Route size={14} />} label="Toolpath (DXF)" fn={() => downloadToolpathDxf(size)} help="review.dxf" />
        <DL id="bead" what="STL" icon={<Cylinder size={14} />} label="Printed preview (STL)" fn={() => downloadPreviewStl(size)} help="review.beadStl" />
        <DL id="model" what="STL" icon={<Box size={14} />} label="3D model, solid (STL)" fn={() => downloadModelStl(size)} help="review.modelStl" />
        </Adv>
        <DL id="pdf" what="report" icon={<FileText size={14} />} label="PDF report" fn={downloadPdf} help="review.pdf" />
        <Adv>
        <Button className="w-full" variant="primary" disabled={working !== null || tp.count < 2} onClick={run('all', 'download pack', () => downloadAll(size))} help="review.zip">
          {working === 'all' ? <Loader2 size={14} className="animate-spin" /> : <FileArchive size={14} />} Download everything (.zip)
        </Button>
        <p className="text-[11px] leading-snug text-muted">The zip has the G-code, PDF report, DXF, both STLs and the session file.</p>
        </Adv>
      </Section>
      <Section title="Present" icon={<Clapperboard size={15} />} help="review.showcase">
        <Button className="w-full" variant={showcase ? 'primary' : undefined} onClick={() => setShowcase(!showcase)} help="review.showcase">
          <Clapperboard size={14} /> {showcase ? 'Stop showcase' : 'Play showcase'}
        </Button>
        <p className="text-[11px] leading-snug text-muted">A slow turntable: the profile, the form growing its texture and twist, the toolpath and the printed preview. Press Esc or click to stop.</p>
        <VideoPanel project={project} tp={tp} />
      </Section>
    </>
  )
}

/** "I had to set the printer's flow to X%" → scale k so the next file is right at 100%. */
function CalibrateFromPrinter({ k, onApply }: { k: number; onApply: (k: number) => void }) {
  const [pct, setPct] = useState('100')
  const v = Number(pct)
  const valid = Number.isFinite(v) && v >= 10 && v <= 300 && v !== 100
  return (
    <div className="rounded-lg border border-line bg-panel-2/60 p-3">
      <HelpTip id="slice.calibrate" className="mb-1.5"><span className="text-xs font-semibold">Calibrate from a print</span></HelpTip>
      <p className="mb-2 text-[11px] leading-snug text-muted">Had to change the flow on the printer to get good walls? Enter the % you used.</p>
      <div className="flex items-center gap-2">
        <div className="flex items-center rounded-md border border-line bg-panel focus-within:border-accent">
          <input
            type="number"
            aria-label="Printer flow percent"
            value={pct}
            min={10}
            max={300}
            onChange={(e) => setPct(e.target.value)}
            className="w-16 bg-transparent px-2 py-1 text-right text-xs tabular-nums outline-none"
          />
          <span className="pr-2 text-[11px] text-muted">%</span>
        </div>
        <Button
          disabled={!valid}
          onClick={() => {
            onApply(Math.round(k * (v / 100) * 1e5) / 1e5)
            setPct('100')
          }}
        >
          Apply
        </Button>
      </div>
      {valid && <p className="mt-1.5 text-[11px] text-muted">k {k} → {(Math.round(k * (v / 100) * 1e5) / 1e5)}. Then set the printer back to 100%.</p>}
    </div>
  )
}

function SourceCard({
  active,
  icon,
  title,
  detail,
  hasFile,
  onSelect,
  onUpload,
  onRemove,
  help,
}: {
  active: boolean
  help?: HelpId
  icon: ReactNode
  title: string
  detail: string
  hasFile?: boolean
  onSelect: () => void
  onUpload?: () => void
  onRemove?: () => void
}) {
  return (
    <div
      className={`group flex items-center gap-2.5 rounded-lg border px-2.5 py-2 transition ${
        active ? 'border-accent bg-accent-soft' : 'border-line hover:border-muted'
      }`}
    >
      <button type="button" onClick={onSelect} className="flex min-w-0 flex-1 items-center gap-2.5 text-left" {...helpHover(help)}>
        <span className={active ? 'text-accent' : 'text-muted'}>{icon}</span>
        <span className="min-w-0">
          <span className={`block text-xs font-semibold ${active ? 'text-accent' : ''}`}>{title}</span>
          <span className="block truncate text-[11px] text-muted">{detail}</span>
        </span>
      </button>
      {help && <HelpInfo id={help} />}
      {onUpload && (
        <button type="button" title={hasFile ? 'Replace file' : 'Upload file'} onClick={onUpload} className="rounded-md p-1 text-muted hover:bg-panel-2 hover:text-fg">
          <Upload size={14} />
        </button>
      )}
      {hasFile && onRemove && (
        <button type="button" title="Remove file" onClick={onRemove} className="rounded-md p-1 text-muted hover:bg-panel-2 hover:text-danger">
          <X size={14} />
        </button>
      )}
    </div>
  )
}

function GcodeBox({ label, value, onChange, onReset }: { label: string; value: string; onChange: (v: string) => void; onReset: () => void }) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <HelpTip id="slice.gcode"><span className="text-xs text-muted">{label}</span></HelpTip>
        <button type="button" onClick={onReset} className="text-[11px] text-muted underline hover:text-fg">
          Reset
        </button>
      </div>
      <textarea
        value={value}
        spellCheck={false}
        onChange={(e) => onChange(e.target.value)}
        rows={6}
        className="scroll-thin w-full resize-y rounded-lg border border-line bg-panel-2 p-2 font-mono text-[11px] leading-relaxed outline-none focus:border-accent"
      />
    </div>
  )
}

/** Choose / replace / remove the Image texture's picture, with a thumbnail. */
function TextureImagePicker() {
  const image = useStore((s) => s.project.design.texture.image)
  const url = useMemo(() => (image ? textureImageUrl(image) : null), [image])
  const choose = () => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = TEXTURE_IMAGE_ACCEPT
    input.onchange = async () => {
      const f = input.files?.[0]
      if (!f) return
      const st = useStore.getState()
      try {
        st.updateTexture({ image: await loadTextureImage(f) })
      } catch (e) {
        st.notify({ kind: 'error', text: e instanceof Error ? e.message : String(e) })
      }
    }
    input.click()
  }
  return (
    <div className="flex items-center gap-2">
      {url ? (
        <img src={url} alt="" className="h-12 w-12 shrink-0 rounded border border-line object-cover" />
      ) : (
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded border border-dashed border-line text-[10px] text-muted">none</div>
      )}
      <div className="min-w-0 flex-1">
        <HelpTip id="texture.image" className="max-w-full"><span className="truncate text-xs">{image ? image.name : 'No picture yet'}</span></HelpTip>
        <div className="text-[11px] text-muted">PNG, JPG or BMP. Black = full amplitude, white = none.</div>
        <div className="mt-1 flex gap-1.5">
          <Button onClick={choose}><Upload size={13} /> {image ? 'Replace' : 'Choose image'}</Button>
          {image && <Button variant="ghost" onClick={() => useStore.getState().updateTexture({ image: null })} title="Remove picture"><Trash2 size={13} /></Button>}
        </div>
      </div>
    </div>
  )
}
