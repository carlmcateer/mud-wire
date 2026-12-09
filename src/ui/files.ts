import { polarize } from '../core/outline'
import { downloadText } from '../core/gcode'
import { parseSession, serializeSession, sessionFileName } from '../io/session'
import { useStore } from '../state/store'

export type FileKind = 'session' | 'section' | 'mesh' | 'unknown'

export const ACCEPT = {
  session: '.mudwire,.mudpath,.json',
  section: '.svg,.dxf',
  mesh: '.stl,.step,.stp',
}

export function fileKind(name: string): FileKind {
  const n = name.toLowerCase()
  if (n.endsWith('.mudwire') || n.endsWith('.mudpath') || n.endsWith('.json')) return 'session'
  if (n.endsWith('.svg') || n.endsWith('.dxf')) return 'section'
  if (n.endsWith('.stl') || n.endsWith('.step') || n.endsWith('.stp')) return 'mesh'
  return 'unknown'
}

export const KIND_LABEL: Record<FileKind, string> = {
  session: 'Open session',
  section: 'Use as extruded section',
  mesh: 'Import mesh',
  unknown: 'Unsupported file',
}

const baseName = (n: string) => n.replace(/\.[^.]+$/, '')

export function saveSession() {
  const { project, view } = useStore.getState()
  downloadText(serializeSession(project, view), sessionFileName(project), 'application/json')
}

export async function openFile(file: File) {
  const st = useStore.getState()
  const kind = fileKind(file.name)
  try {
    if (kind === 'session') {
      const { project, view } = parseSession(await file.text())
      st.loadProject(project)
      if (view) st.setView(view as 'profile' | '3d' | 'toolpath')
      st.notify({ kind: 'info', text: `Opened session “${file.name}”.` })
    } else if (kind === 'section') {
      st.setBusy('Reading outline…')
      const text = await file.text()
      const loops = file.name.toLowerCase().endsWith('.dxf')
        ? (await import('../import/dxf')).parseDxf(text)
        : (await import('../import/svg')).parseSvg(text)
      const { radii, aspect, warnings } = polarize(loops)
      st.setSection({ name: file.name, radii, aspect })
      st.setSidebarTab('start')
      if (st.project.design.name === 'Untitled vase') st.updateDesign({ name: baseName(file.name) })
      st.notify({ kind: 'info', text: [`Section “${file.name}” loaded — the profile curve now sets its size.`, ...warnings].join(' ') })
    } else if (kind === 'mesh') {
      st.setBusy(file.name.toLowerCase().endsWith('.stl') ? 'Reading STL…' : 'Loading STEP importer…')
      const buf = await file.arrayBuffer()
      const m = await import('../import/mesh')
      const raw = file.name.toLowerCase().endsWith('.stl') ? await m.parseStl(buf, file.name) : await m.parseStep(buf, file.name)
      st.setPendingMesh(raw)
    } else {
      st.notify({ kind: 'error', text: `“${file.name}” isn’t supported. Use .mudwire, .svg, .dxf, .stl or .step.` })
    }
  } catch (e) {
    st.notify({ kind: 'error', text: e instanceof Error ? e.message : String(e) })
  } finally {
    st.setBusy(null)
  }
}

/** Show a file picker and open the chosen file. */
export function pickFile(accept: string) {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = accept
  input.onchange = () => {
    const f = input.files?.[0]
    if (f) openFile(f)
  }
  input.click()
}
