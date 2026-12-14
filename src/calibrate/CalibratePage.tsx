import { ArrowLeft, BookOpen, ClipboardCopy, Download, FlaskConical, Printer as PrinterIcon, Trash2, Upload } from 'lucide-react'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import {
  distanceToolpath,
  expectedMass,
  kFromMass,
  lineMatrixToolpath,
  presetCode,
  steps,
  suggestPreset,
  towerToolpath,
  type CalibTest,
  type CalibTestKind,
  type LogEntry,
} from '../core/calibration'
import { defaultDesign, NOZZLE_PRESETS } from '../core/defaults'
import { downloadText, formatDuration, gcodeFileName, generateGcode } from '../core/gcode'
import { getPrinter, PRINTERS } from '../core/printers'
import type { Project } from '../core/types'
import { docsPageUrl, type HelpId } from '../help/topics'
import { useStore } from '../state/store'
import { Button, NumberField, Section, Segmented } from '../ui/controls'
import { HelpLayer, HelpTip } from '../ui/HelpCard'
import { useApplyTheme } from '../ui/theme'
import { ToolpathView } from '../ui/ToolpathView'
import { TESTS, useCalib } from './store'

const TEST_LABEL: Record<CalibTestKind, string> = { flowTower: 'Flow tower', feedTower: 'Feed tower', matrix: 'Line matrix', distance: 'Distance' }
const TEST_HELP: Record<CalibTestKind, HelpId> = { flowTower: 'calib.flowTower', feedTower: 'calib.feedTower', matrix: 'calib.matrix', distance: 'calib.distance' }
/** Short names for the test picker. */
const TEST_TAB: Record<CalibTestKind, string> = { flowTower: 'Flow', feedTower: 'Feed', matrix: 'Lines', distance: 'Weigh' }
const TEST_SLUG: Record<CalibTestKind, string> = { flowTower: 'flow_tower', feedTower: 'feed_tower', matrix: 'line_matrix', distance: 'distance' }

const inputCls = 'w-full rounded-lg border border-line bg-panel-2 px-2.5 py-1.5 text-[13px] outline-none focus:border-accent'
const parseList = (s: string) =>
  s
    .split(/[\s,;]+/)
    .map(Number)
    .filter((v) => Number.isFinite(v) && v > 0)

/** The test for the current settings. */
function useTest(): CalibTest {
  const s = useCalib()
  return useMemo(() => {
    const setup = { printerId: s.printerId, print: s.print }
    if (s.test === 'flowTower') return towerToolpath(setup, s.flowTower)
    if (s.test === 'feedTower') return towerToolpath(setup, s.feedTower)
    if (s.test === 'matrix') return lineMatrixToolpath(setup, s.matrix)
    return distanceToolpath(setup, s.distance)
  }, [s.printerId, s.print, s.test, s.flowTower, s.feedTower, s.matrix, s.distance])
}

function testName(test: CalibTestKind, nozzle: number) {
  return `calib_${TEST_SLUG[test]}_${String(nozzle).replace('.', '-')}mm`
}

export function CalibratePage() {
  useApplyTheme()
  const s = useCalib()
  const test = useTest()
  const project: Project = useMemo(() => ({ design: { ...defaultDesign(), name: testName(s.test, s.print.nozzle), printerId: s.printerId }, print: s.print }), [s.test, s.print, s.printerId])
  const exportGcode = () => downloadText(generateGcode(project, test.tp), gcodeFileName(project.design.name))
  const base = import.meta.env.BASE_URL

  return (
    <>
    <div className="flex h-full flex-col print:hidden">
      <header className="flex shrink-0 flex-wrap items-center gap-3 border-b border-line bg-panel px-3 py-2 md:h-14 md:py-0">
        <img src={`${base}icon.svg`} alt="" className="h-8 w-8 rounded-lg" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[13px] font-semibold leading-tight tracking-tight">
            <FlaskConical size={14} className="text-accent" /> Calibration kit
            {__PREVIEW__ && <span className="rounded bg-orange-600 px-1 py-px text-[9px] font-semibold uppercase tracking-wide text-white">Preview</span>}
          </div>
          <div className="text-xs text-muted">Test prints for nozzle flow, feed rate and k</div>
        </div>
        <a href={docsPageUrl('calibration')} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs text-muted hover:bg-panel-2 hover:text-fg">
          <BookOpen size={14} /> Guide
        </a>
        <a href={base} className="flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs hover:bg-panel-2">
          <ArrowLeft size={14} /> Back to the editor
        </a>
      </header>
      <HelpLayer />

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
        <aside className="shrink-0 border-line bg-panel lg:w-[320px] lg:overflow-y-auto lg:border-r">
          <SetupPanel />
          <TestPanel test={test} />
          <div className="flex flex-wrap gap-2 p-4">
            <Button variant="primary" onClick={exportGcode} disabled={test.tp.count < 2 || test.tp.warnings.some((w) => w.level === 'error')}>
              <Download size={15} /> Export G-code
            </Button>
            <Button onClick={() => window.print()} title="Print a sheet to judge the test at the printer">
              <PrinterIcon size={15} /> Result sheet
            </Button>
          </div>
        </aside>

        <main className="relative h-[55dvh] min-h-[320px] shrink-0 lg:h-auto lg:min-w-0 lg:flex-1 lg:shrink">
          <ToolpathView key={s.test} project={project} tp={test.tp} />
          <Stats test={test} />
        </main>

        <aside className="shrink-0 border-line bg-panel lg:w-[340px] lg:overflow-y-auto lg:border-l">
          <RecordPanel test={test} />
          <SuggestPanel />
          <LogPanel />
        </aside>
      </div>
    </div>
    <ResultSheet test={test} />
    </>
  )
}

function SetupPanel() {
  const { printerId, print, clay, setPrinter, setNozzle, updatePrint, setClay } = useCalib()
  return (
    <Section title="Test settings" help="calib.setup">
      <Field label="Printer">
        <select value={printerId} onChange={(e) => setPrinter(e.target.value)} className={inputCls} aria-label="Printer">
          {PRINTERS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Nozzle" help="calib.setup">
        <select value={print.nozzle} onChange={(e) => setNozzle(Number(e.target.value))} className={inputCls} aria-label="Nozzle">
          {!NOZZLE_PRESETS.some((q) => q.nozzle === print.nozzle) && <option value={print.nozzle}>{print.nozzle} mm</option>}
          {NOZZLE_PRESETS.map((q) => (
            <option key={q.nozzle} value={q.nozzle}>
              {q.nozzle} mm nozzle — {q.tested ? 'tested' : 'not tested yet'}
            </option>
          ))}
        </select>
      </Field>
      <NumberField label="Layer height" unit="mm" value={print.layerHeight} min={0.2} max={20} step={0.1} slider={false} onChange={(layerHeight) => updatePrint({ layerHeight })} />
      <NumberField label="First layer height" unit="mm" value={print.firstLayerHeight} min={0.1} max={20} step={0.1} slider={false} onChange={(firstLayerHeight) => updatePrint({ firstLayerHeight })} />
      <NumberField label="Feed rate" unit="mm/min" value={print.feedrate} min={50} max={6000} step={50} slider={false} onChange={(feedrate) => updatePrint({ feedrate })} />
      <NumberField label="Flow" value={print.flow} min={0.1} max={3} step={0.01} slider={false} onChange={(flow) => updatePrint({ flow })} />
      <NumberField label="Extrusion k" value={print.extrusionK} min={0.001} max={0.5} step={0.0005} slider={false} onChange={(extrusionK) => updatePrint({ extrusionK })} />
      <NumberField label="Travel feed rate" unit="mm/min" value={print.travelFeedrate} min={100} max={10000} step={100} slider={false} onChange={(travelFeedrate) => updatePrint({ travelFeedrate })} />
      <Field label="Clay (for the log)">
        <input value={clay} onChange={(e) => setClay(e.target.value)} placeholder="e.g. grogged stoneware" className={inputCls} />
      </Field>
    </Section>
  )
}

function TestPanel({ test }: { test: CalibTest }) {
  const s = useCalib()
  const tower = s.test === 'flowTower' ? s.flowTower : s.feedTower
  const setTower = s.test === 'flowTower' ? s.setFlowTower : s.setFeedTower
  const isFlow = s.test === 'flowTower'
  return (
    <Section title={`Test: ${TEST_LABEL[s.test]}`} help={TEST_HELP[s.test]}>
      <div className="flex flex-wrap gap-1">
        <Segmented<CalibTestKind> size="sm" value={s.test} onChange={s.setTest} options={TESTS.map((t) => ({ value: t, label: TEST_TAB[t], help: TEST_HELP[t] }))} />
      </div>
      {(s.test === 'flowTower' || s.test === 'feedTower') && (
        <>
          <div className="space-y-3.5">
            <NumberField label="From" value={tower.from} min={isFlow ? 0.1 : 50} max={isFlow ? 3 : 6000} step={isFlow ? 0.05 : 50} slider={false} onChange={(from) => setTower({ from })} />
            <NumberField label="To" value={tower.to} min={isFlow ? 0.1 : 50} max={isFlow ? 3 : 6000} step={isFlow ? 0.05 : 50} slider={false} onChange={(to) => setTower({ to })} />
            <NumberField label="Step" value={tower.step} min={isFlow ? 0.01 : 10} max={isFlow ? 1 : 2000} step={isFlow ? 0.01 : 10} slider={false} onChange={(step) => setTower({ step })} />
          </div>
          <p className="text-[11px] text-muted">
            {steps(tower.from, tower.to, tower.step).length} bands: {steps(tower.from, tower.to, tower.step).join(', ')} {isFlow ? '' : 'mm/min'}
          </p>
          <NumberField label="Layers per band" value={tower.layersPerBand} min={1} max={20} step={1} slider={false} onChange={(layersPerBand) => setTower({ layersPerBand })} />
          <NumberField label="Diameter" unit="mm" value={tower.diameter} min={20} max={400} step={5} slider={false} onChange={(diameter) => setTower({ diameter })} />
        </>
      )}
      {s.test === 'matrix' && (
        <>
          <ListField label="Feed rates (rows, mm/min)" value={s.matrix.feeds} onChange={(feeds) => s.setMatrix({ feeds })} max={10000} />
          <ListField label="Flows (columns)" value={s.matrix.flows} onChange={(flows) => s.setMatrix({ flows })} max={3} />
          <NumberField label="Line length" unit="mm" value={s.matrix.length} min={10} max={300} step={5} slider={false} onChange={(length) => s.setMatrix({ length })} />
          <NumberField label="Gap between lines" unit="mm" value={s.matrix.gap} min={2} max={100} step={1} slider={false} onChange={(gap) => s.setMatrix({ gap })} />
          <p className="text-[11px] leading-snug text-muted">Line A1 is front left, with a short tail towards the front. Rows A, B, C… go back; columns 1, 2, 3… go right.</p>
        </>
      )}
      {s.test === 'distance' && (
        <>
          <NumberField label="Pass length" unit="mm" value={s.distance.length} min={20} max={380} step={10} slider={false} onChange={(length) => s.setDistance({ length })} />
          <NumberField label="Passes" value={s.distance.passes} min={1} max={40} step={1} slider={false} onChange={(passes) => s.setDistance({ passes })} />
          <NumberField label="Clay density" unit="g/cm³" value={s.distance.density} min={0.5} max={5} step={0.05} slider={false} onChange={(density) => s.setDistance({ density })} />
          <p className="text-[11px] leading-snug text-muted">
            Printed at flow 1. Expect about <b className="text-fg">{expectedMass(test.tp.stats.totalE, s.print.extrusionK, s.distance.density).toFixed(0)} g</b> of clay if k is right.
          </p>
        </>
      )}
    </Section>
  )
}

function ListField({ label, value, onChange, max }: { label: string; value: number[]; onChange: (v: number[]) => void; max: number }) {
  const [text, setText] = useState(value.join(', '))
  return (
    <Field label={label}>
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          const l = parseList(text)
            .filter((v) => v <= max)
            .slice(0, 12)
          if (l.length) onChange(l)
          setText((l.length ? l : value).join(', '))
        }}
        className={inputCls}
      />
    </Field>
  )
}

function Field({ label, help, children }: { label: string; help?: HelpId; children: ReactNode }) {
  return (
    <div>
      <HelpTip id={help} className="mb-1">
        <span className="text-xs text-muted">{label}</span>
      </HelpTip>
      {children}
    </div>
  )
}

function Stats({ test }: { test: CalibTest }) {
  const { print, distance } = useCalib()
  const st = test.tp.stats
  const grams = (st.volume * distance.density).toFixed(0)
  return (
    <div className="pointer-events-none absolute right-4 top-4 w-[220px] space-y-2">
      <div className="rounded-xl border border-line bg-panel/90 px-3 py-2 text-[11px] backdrop-blur">
        {[
          ['Print time', formatDuration(st.time)],
          ['Path', `${(st.printLength / 1000).toFixed(2)} m`],
          ['Height', `${st.height.toFixed(1)} mm`],
          ['Across', `${st.maxDiameter.toFixed(0)} mm`],
          ['Clay', `${st.volume.toFixed(0)} cm³ · ~${grams} g`],
          ['Total E', st.totalE.toFixed(1)],
          ['E per mm at flow 1', (print.extrusionK * print.layerHeight * print.nozzle).toFixed(4)],
        ].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-2 py-0.5">
            <span className="text-muted">{k}</span>
            <span className="font-medium tabular-nums">{v}</span>
          </div>
        ))}
      </div>
      {test.tp.warnings.map((w) => (
        <div key={w.text} className={`rounded-lg border bg-panel/90 px-3 py-2 text-[11px] ${w.level === 'error' ? 'border-danger/60 text-danger' : 'border-warn/60 text-warn'}`}>
          {w.text}
        </div>
      ))}
    </div>
  )
}

function RecordPanel({ test }: { test: CalibTest }) {
  const s = useCalib()
  const [pick, setPick] = useState(0)
  const [mass, setMass] = useState(0)
  const [notes, setNotes] = useState('')
  const [saved, setSaved] = useState(false)
  const item = test.items[Math.min(pick, test.items.length - 1)]
  const k = s.test === 'distance' && mass > 0 ? kFromMass(test.tp.stats.totalE, mass, s.distance.density) : undefined

  const record = () => {
    const e: LogEntry = {
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      date: new Date().toISOString(),
      test: s.test,
      nozzle: s.print.nozzle,
      layerHeight: s.print.layerHeight,
      kUsed: s.print.extrusionK,
      flowUsed: s.print.flow,
      feedUsed: s.print.feedrate,
      clay: s.clay,
      notes,
    }
    if (s.test === 'flowTower') e.flow = item.flow
    if (s.test === 'feedTower') e.feed = item.feed
    if (s.test === 'matrix') Object.assign(e, { flow: item.flow, feed: item.feed })
    if (s.test === 'distance') Object.assign(e, { k: Math.round(k! * 100000) / 100000, massG: mass, density: s.distance.density })
    s.addEntry(e)
    setNotes('')
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  return (
    <Section title="Record a result" help="calib.record">
      {s.test !== 'distance' ? (
        <Field label={s.test === 'matrix' ? 'Best line' : 'Best band'}>
          <select value={pick} onChange={(e) => setPick(Number(e.target.value))} className={inputCls}>
            {test.items.map((it, i) => (
              <option key={it.label} value={i}>
                {it.label} — {s.test === 'flowTower' ? `flow ${it.flow}` : s.test === 'feedTower' ? `feed ${it.feed} mm/min` : `feed ${it.feed}, flow ${it.flow}`}
              </option>
            ))}
          </select>
        </Field>
      ) : (
        <>
          <NumberField label="Weighed mass" unit="g" value={mass} min={0} max={100000} step={1} slider={false} onChange={setMass} />
          <p className="text-[11px] leading-snug text-muted">
            Expected {expectedMass(test.tp.stats.totalE, s.print.extrusionK, s.distance.density).toFixed(0)} g at k {s.print.extrusionK}.
            {k !== undefined && (
              <>
                {' '}
                Measured k: <b className="text-fg">{k.toFixed(5)}</b> ({((k / s.print.extrusionK - 1) * 100).toFixed(0)}%)
              </>
            )}
          </p>
          {k !== undefined && Math.abs(k / s.print.extrusionK - 1) > 0.5 && (
            <p className="rounded-lg border border-warn/60 px-2.5 py-1.5 text-[11px] text-warn">That is far from the k it was printed with. Check the weight (grams, the whole strip, no board) before saving.</p>
          )}
        </>
      )}
      <Field label="Notes">
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="What you saw: gaps, bulges, tearing…" className={inputCls} />
      </Field>
      <Button variant="primary" onClick={record} disabled={s.test === 'distance' ? !(k && Number.isFinite(k)) : !item}>
        {saved ? 'Saved to the log' : `Save ${s.print.nozzle} mm result`}
      </Button>
    </Section>
  )
}

function SuggestPanel() {
  const { print, log, updatePrint } = useCalib()
  const sug = suggestPreset(print.nozzle, log)
  const current = NOZZLE_PRESETS.find((q) => q.nozzle === print.nozzle)
  const [copied, setCopied] = useState('')
  const copy = (what: string, text: string) => {
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(what)
      setTimeout(() => setCopied(''), 1500)
    })
  }
  const useInEditor = () => {
    if (!sug) return
    const { layerHeight, firstLayerHeight, feedrate, flow, baseSpacing, baseFlow, extrusionK } = sug.row
    useStore.getState().updatePrint({ nozzle: print.nozzle, layerHeight, firstLayerHeight, feedrate, flow, baseSpacing, baseFlow, ...(extrusionK ? { extrusionK } : {}) })
    setCopied('editor')
  }
  return (
    <Section title={`Preset for the ${print.nozzle} mm nozzle`} help="calib.suggest">
      {!sug ? (
        <p className="text-xs text-muted">No results for this nozzle yet. Print a test and record what you saw.</p>
      ) : (
        <>
          <table className="w-full text-[11px]">
            <thead className="text-muted">
              <tr>
                <th className="text-left font-normal" />
                <th className="text-right font-normal">Now</th>
                <th className="text-right font-normal">Suggested</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {(
                [
                  ['Layer height', current?.layerHeight, sug.row.layerHeight],
                  ['Feed rate', current?.feedrate, sug.row.feedrate],
                  ['Flow', current?.flow, sug.row.flow],
                  ['k', current?.extrusionK ?? 0.0175, sug.row.extrusionK ?? current?.extrusionK ?? 0.0175],
                ] as const
              ).map(([k, a, b]) => (
                <tr key={k} className="border-t border-line">
                  <td className="py-1 text-muted">{k}</td>
                  <td className="py-1 text-right">{a ?? '—'}</td>
                  <td className={`py-1 text-right ${a !== b ? 'font-semibold text-accent' : ''}`}>{b}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {(sug.row.flow < 0.5 || sug.row.flow > 2 || (sug.row.extrusionK && Math.abs(sug.row.extrusionK / 0.0175 - 1) > 0.5)) && (
            <p className="rounded-lg border border-warn/60 px-2.5 py-1.5 text-[11px] text-warn">These values are far from the usual range: check the results in the log before using them.</p>
          )}
          <p className="text-[11px] leading-snug text-muted">
            From {[sug.from.flow && `flow: ${TEST_LABEL[sug.from.flow.test]}`, sug.from.feed && `feed: ${TEST_LABEL[sug.from.feed.test]}`, sug.from.k && 'k: distance test'].filter(Boolean).join(' · ') || 'the newest result'}. Flow is converted to the suggested k.
          </p>
          <div className="flex flex-wrap gap-1.5">
            <Button onClick={() => copy('code', presetCode(sug.row))}>
              <ClipboardCopy size={14} /> {copied === 'code' ? 'Copied' : 'Copy code'}
            </Button>
            <Button onClick={() => copy('json', JSON.stringify(sug.row, null, 2))}>{copied === 'json' ? 'Copied' : 'Copy JSON'}</Button>
            <Button variant="ghost" onClick={useInEditor} title="Put these settings in the editor's print settings">
              {copied === 'editor' ? 'Set in the editor' : 'Use in editor'}
            </Button>
          </div>
          <button type="button" className="text-[11px] text-muted underline hover:text-fg" onClick={() => updatePrint({ ...sug.row })}>
            Load into the test settings
          </button>
        </>
      )}
    </Section>
  )
}

function LogPanel() {
  const { log, print, removeEntry, importLog } = useCalib()
  const [all, setAll] = useState(false)
  const [confirm, setConfirm] = useState<string | null>(null)
  const [msg, setMsg] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const shown = all ? log : log.filter((e) => e.nozzle === print.nozzle)
  const exportLog = () => {
    const d = new Date()
    const p = (n: number) => String(n).padStart(2, '0')
    downloadText(JSON.stringify({ kind: 'mud-wire-calibration', version: 1, log }, null, 2), `mudwire_calibration_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}.json`, 'application/json')
  }
  const onFile = async (f: File) => {
    try {
      const n = importLog(JSON.parse(await f.text()))
      setMsg(`${n} result${n === 1 ? '' : 's'} imported.`)
    } catch {
      setMsg('That file is not a calibration log.')
    }
  }
  return (
    <Section title={`Log (${log.length})`} help="calib.record">
      <div className="flex items-center justify-between text-xs">
        <Segmented
          size="sm"
          value={all ? 'all' : 'this'}
          onChange={(v) => setAll(v === 'all')}
          options={[
            { value: 'this', label: `${print.nozzle} mm` },
            { value: 'all', label: 'All' },
          ]}
        />
        <div className="flex gap-1">
          <Button variant="ghost" title="Export the log (.json)" onClick={exportLog} disabled={!log.length}>
            <Download size={14} />
          </Button>
          <Button variant="ghost" title="Import a log (.json)" onClick={() => file.current?.click()}>
            <Upload size={14} />
          </Button>
          <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        </div>
      </div>
      {msg && <p className="text-[11px] text-muted">{msg}</p>}
      {!shown.length && <p className="text-xs text-muted">Nothing recorded yet.</p>}
      <ul className="space-y-1.5">
        {shown.map((e) => (
          <li key={e.id} className="rounded-lg border border-line bg-panel-2/50 px-2.5 py-1.5 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">
                {e.nozzle} mm · {TEST_LABEL[e.test]}
              </span>
              <span className="flex items-center gap-1 text-muted">
                {new Date(e.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
                {confirm === e.id ? (
                  <button type="button" className="text-danger hover:underline" onClick={() => (removeEntry(e.id), setConfirm(null))}>
                    Delete?
                  </button>
                ) : (
                  <button type="button" aria-label="Delete result" className="hover:text-danger" onClick={() => setConfirm(e.id)}>
                    <Trash2 size={12} />
                  </button>
                )}
              </span>
            </div>
            <div className="text-muted">
              {[e.flow !== undefined && `flow ${e.flow}`, e.feed !== undefined && `feed ${e.feed}`, e.k !== undefined && `k ${e.k} (${e.massG} g)`].filter(Boolean).join(' · ')} · layer {e.layerHeight} · k used {e.kUsed}
              {e.clay && ` · ${e.clay}`}
            </div>
            {e.notes && <div className="mt-0.5 italic text-muted">{e.notes}</div>}
          </li>
        ))}
      </ul>
    </Section>
  )
}

/** Printed (window.print) to take to the printer: the test's bands or lines with boxes to tick. */
function ResultSheet({ test }: { test: CalibTest }) {
  const s = useCalib()
  const p = s.print
  return (
    <div className="hidden bg-white p-8 text-[12px] text-black print:block">
      <h1 className="text-lg font-semibold">
        Mud Wire calibration · {TEST_LABEL[s.test]} · {p.nozzle} mm nozzle
      </h1>
      <p className="mt-1">
        {new Date().toLocaleString()} · {getPrinter(s.printerId).name} · layer {p.layerHeight} mm · feed {p.feedrate} mm/min · flow {p.flow} · k {p.extrusionK}
        {s.clay && ` · clay: ${s.clay}`}
      </p>
      {s.test === 'distance' ? (
        <table className="mt-4 border-collapse">
          <tbody>
            {[
              ['Path length', `${test.tp.stats.printLength.toFixed(0)} mm`],
              ['Total E', test.tp.stats.totalE.toFixed(2)],
              ['Expected mass', `${expectedMass(test.tp.stats.totalE, p.extrusionK, s.distance.density).toFixed(0)} g (density ${s.distance.density})`],
              ['Weighed mass', ''],
            ].map(([k, v]) => (
              <tr key={k}>
                <td className="border border-black px-3 py-2 font-semibold">{k}</td>
                <td className="w-56 border border-black px-3 py-2">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <table className="mt-4 w-full border-collapse">
          <thead>
            <tr>
              {['', s.test === 'matrix' ? 'Line' : 'Band', 'Flow', 'Feed (mm/min)', s.test === 'matrix' ? '' : 'Height (mm)', 'Notes'].map((h, i) => (
                <th key={i} className="border border-black px-2 py-1 text-left">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {test.items.map((it) => (
              <tr key={it.label}>
                <td className="w-8 border border-black px-2 py-2">☐</td>
                <td className="border border-black px-2 py-2 font-semibold">{it.label}</td>
                <td className="border border-black px-2 py-2">{it.flow}</td>
                <td className="border border-black px-2 py-2">{it.feed}</td>
                <td className="border border-black px-2 py-2">{it.z0 !== undefined ? `${it.z0.toFixed(1)}–${it.z1!.toFixed(1)}` : ''}</td>
                <td className="w-1/3 border border-black px-2 py-2" />
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="mt-4">
        {s.test === 'matrix'
          ? 'A1 is front left (the line with the tail). Rows A, B, C… go back; columns 1, 2, 3… go right.'
          : s.test === 'distance'
            ? 'Lift the whole strip off while wet, weigh it, and enter the mass in the kit.'
            : 'Band 1 is at the bottom. A small bump on the wall marks the start of each band after the first.'}
      </p>
    </div>
  )
}
