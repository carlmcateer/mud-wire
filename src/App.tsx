import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { Loader2, Upload, X } from 'lucide-react'
import { buildProfile } from './core/profile'
import { makeSurface } from './core/surface'
import { exportGcode } from './ui/downloads'
import { useStore } from './state/store'
import { Sidebar } from './ui/Sidebar'
import { HelpLayer } from './ui/HelpCard'
import { TopBar } from './ui/TopBar'
import { ProfileEditor } from './ui/ProfileEditor'
import { SectionsEditor } from './ui/SectionsEditor'
import { Vase3D } from './ui/Vase3D'
import { ToolpathView } from './ui/ToolpathView'
import { PreviewView } from './ui/PreviewView'
import { Showcase } from './ui/Showcase'
import { StatsPanel } from './ui/StatsPanel'
import { MeshImportDialog } from './ui/MeshImportDialog'
import { Welcome } from './ui/Welcome'
import { fileKind, KIND_LABEL, openFile, type FileKind } from './ui/files'
import { useApplyTheme } from './ui/theme'
import { useToolpath } from './ui/useToolpath'

export default function App() {
  useApplyTheme()
  const project = useStore((s) => s.project)
  const view = useStore((s) => s.view)
  const showcase = useStore((s) => s.showcase)
  // Heavy geometry follows the editor with a small lag so dragging stays smooth.
  const deferred = useDeferredValue(project)
  const lut = useMemo(() => buildProfile(deferred.design.points), [deferred.design.points])
  const surface = useMemo(() => makeSurface(deferred, lut), [deferred, lut])
  const { tp, busy } = useToolpath(project)

  return (
    <div className="flex h-full flex-col">
      <TopBar onExport={exportGcode} canExport={tp.count > 1} />
      <HelpLayer />
      {/* Phones: the viewport on top and the settings below it; wider screens: settings on the left. */}
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <Sidebar tp={tp} />
        <main className="relative order-first h-[44dvh] min-h-[260px] min-w-0 shrink-0 md:order-none md:h-auto md:min-h-0 md:flex-1 md:shrink">
          {view === 'profile' && (project.design.source === 'loft' && project.design.loft ? <SectionsEditor loft={project.design.loft} /> : <ProfileEditor surface={surface} />)}
          {view === '3d' && <Vase3D project={deferred} surface={surface} />}
          {view === 'toolpath' && <ToolpathView project={deferred} tp={tp} />}
          {view === 'preview' && <PreviewView project={deferred} tp={tp} />}
          <div className="pointer-events-none absolute right-4 top-4 hidden md:block">
            <StatsPanel tp={tp} busy={busy} />
          </div>
          {showcase && tp.count > 1 && <Showcase project={deferred} surface={surface} tp={tp} />}
          <Toast />
        </main>
      </div>
      <DropZone />
      <MeshImportDialog />
      <Busy />
      <Welcome />
    </div>
  )
}

function Toast() {
  const notice = useStore((s) => s.notice)
  const notify = useStore((s) => s.notify)
  useEffect(() => {
    if (!notice || notice.kind === 'error') return
    const t = setTimeout(() => notify(null), 6000)
    return () => clearTimeout(t)
  }, [notice, notify])
  if (!notice) return null
  return (
    <div
      role="status"
      className={`absolute left-1/2 top-4 z-20 flex w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 items-start gap-2 rounded-xl border bg-panel px-3.5 py-2.5 text-[12.5px] leading-snug shadow-lg ${
        notice.kind === 'error' ? 'border-danger/60 text-danger' : 'border-line'
      }`}
    >
      <span className="flex-1">{notice.text}</span>
      <button type="button" aria-label="Dismiss" onClick={() => notify(null)} className="rounded p-0.5 text-muted hover:text-fg">
        <X size={14} />
      </button>
    </div>
  )
}

function Busy() {
  const busy = useStore((s) => s.busy)
  if (!busy) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-[2px]">
      <div className="flex items-center gap-2.5 rounded-xl border border-line bg-panel px-4 py-3 text-sm shadow-xl">
        <Loader2 size={16} className="animate-spin text-accent" /> {busy}
      </div>
    </div>
  )
}

/** Full-window drop target for sessions, sections and meshes. */
function DropZone() {
  const [kind, setKind] = useState<FileKind | null>(null)
  const depth = useRef(0)
  useEffect(() => {
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files')
    const guess = (e: DragEvent): FileKind => {
      const item = e.dataTransfer?.items?.[0]
      const f = item?.getAsFile?.()
      return f ? fileKind(f.name) : 'session'
    }
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth.current++
      setKind(guess(e))
    }
    const over = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault()
    }
    const leave = () => {
      depth.current = Math.max(0, depth.current - 1)
      if (depth.current === 0) setKind(null)
    }
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth.current = 0
      setKind(null)
      const f = e.dataTransfer?.files?.[0]
      if (f) openFile(f)
    }
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
    }
  }, [])
  if (!kind) return null
  return (
    <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-accent/10 p-8 backdrop-blur-[1px]">
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed border-accent text-accent">
        <Upload size={36} />
        <div className="text-lg font-semibold">Drop to {KIND_LABEL[kind].toLowerCase()}</div>
        <div className="text-sm text-muted">.mudwire session · .svg / .dxf section · .stl / .step mesh</div>
      </div>
    </div>
  )
}
