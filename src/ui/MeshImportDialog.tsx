import { useMemo, useState } from 'react'
import { Box, X } from 'lucide-react'
import { buildMeshData, guessUp, placeMesh, UNITS, type UpAxis } from '../import/mesh'
import { getPrinter } from '../core/printers'
import { useStore } from '../state/store'
import { Button, Segmented } from './controls'

export function MeshImportDialog() {
  const raw = useStore((s) => s.pendingMesh)
  const printerId = useStore((s) => s.project.design.printerId)
  if (!raw) return null
  return <Dialog key={raw.name + raw.triangles.length} printerId={printerId} />
}

function Dialog({ printerId }: { printerId: string }) {
  const raw = useStore((s) => s.pendingMesh)!
  const { setPendingMesh, setMesh, notify, updateDesign, project } = useStore.getState()
  const [up, setUp] = useState<UpAxis>(() => guessUp(raw))
  const [unit, setUnit] = useState(1)
  const [working, setWorking] = useState(false)
  const printer = getPrinter(printerId)
  const size = useMemo(() => placeMesh(raw, { up, scale: unit }).size, [raw, up, unit])
  const tooBig = size[2] > printer.height || Math.max(size[0], size[1]) > printer.diameter
  const tooSmall = Math.max(...size) < 20

  const confirm = () => {
    setWorking(true)
    // Let the spinner paint before the (blocking) slicing work.
    setTimeout(() => {
      try {
        const { mesh, warnings } = buildMeshData(raw, { up, scale: unit })
        setMesh(mesh)
        useStore.getState().setSidebarTab('start')
        if (project.design.name === 'Untitled vase') updateDesign({ name: raw.name.replace(/\.[^.]+$/, '') })
        notify({ kind: 'info', text: [`Imported “${raw.name}”. The Shape tools are paused while a mesh is in use.`, ...warnings].join(' ') })
        setPendingMesh(null)
      } catch (e) {
        notify({ kind: 'error', text: e instanceof Error ? e.message : String(e) })
        setWorking(false)
      }
    }, 30)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
      <div role="dialog" aria-modal="true" aria-label="Import mesh" className="w-full max-w-md rounded-2xl border border-line bg-panel p-5 shadow-2xl">
        <div className="mb-4 flex items-start gap-3">
          <div className="rounded-lg bg-accent-soft p-2 text-accent">
            <Box size={18} />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-[15px] font-semibold">Import mesh</h2>
            <p className="truncate text-xs text-muted">
              {raw.name} · {(raw.triangles.length / 9).toLocaleString()} triangles
            </p>
          </div>
          <button type="button" aria-label="Cancel" onClick={() => setPendingMesh(null)} className="rounded-md p-1 text-muted hover:bg-panel-2 hover:text-fg">
            <X size={16} />
          </button>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted">Up axis in the file</span>
            <Segmented size="sm" value={up} onChange={setUp} options={[{ value: 'z', label: 'Z up' }, { value: 'y', label: 'Y up' }]} />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted">File units</span>
            <Segmented
              size="sm"
              value={String(unit)}
              onChange={(v) => setUnit(Number(v))}
              options={UNITS.map((u) => ({ value: String(u.scale), label: u.label }))}
            />
          </div>
          <div className="rounded-lg border border-line bg-panel-2 p-3 text-xs">
            <div className="flex justify-between">
              <span className="text-muted">Size</span>
              <span className="font-medium tabular-nums">
                {size[0].toFixed(0)} × {size[1].toFixed(0)} × {size[2].toFixed(0)} mm (W × D × H)
              </span>
            </div>
            {tooBig && <p className="mt-2 text-danger">Larger than the {printer.name} (Ø{printer.diameter} × {printer.height} mm). Check the units.</p>}
            {tooSmall && <p className="mt-2 text-warn">Very small — the file might be in cm or m.</p>}
          </div>
          <p className="text-[11px] leading-snug text-muted">
            The model is centred on the bed and sliced into a single outer wall. Hollow or solid models both work; only the outside
            surface is used. Shapes with deep undercuts can’t be printed as a spiral.
          </p>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <Button onClick={() => setPendingMesh(null)}>Cancel</Button>
          <Button variant="primary" onClick={confirm} disabled={working}>
            {working ? 'Slicing…' : 'Import'}
          </Button>
        </div>
      </div>
    </div>
  )
}
