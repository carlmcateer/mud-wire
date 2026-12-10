import { downloadBlob, downloadText, gcodeFileName, generateGcode } from '../core/gcode'
import { makeSurface } from '../core/surface'
import { generateToolpath, type Toolpath } from '../core/toolpath'
import type { Project } from '../core/types'
import { beadStl, exportStem, toolpathDxf, vaseStl, type ExportSize } from '../io/exports'
import { serializeSession } from '../io/session'
import { useStore } from '../state/store'

/** The current project and a toolpath made from it now (the view's toolpath can lag the editor). */
function fresh(): { project: Project; tp: Toolpath } {
  const project = useStore.getState().project
  return { project, tp: generateToolpath(project) }
}

/** Ask before exporting a design with errors. False if the user backs out. */
function confirmErrors(tp: Toolpath): boolean {
  const errors = tp.warnings.filter((w) => w.level === 'error').map((w) => w.text)
  return !errors.length || window.confirm(`This design has problems:\n\n• ${errors.join('\n• ')}\n\nExport anyway?`)
}

const stl = (bytes: Uint8Array) => new Blob([bytes as BlobPart], { type: 'model/stl' })
const sizeTag = (size: ExportSize) => (size === 'fired' ? '_fired' : '_printed')

export function exportGcode() {
  const { project, tp } = fresh()
  if (!confirmErrors(tp)) return
  downloadText(generateGcode(project, tp), gcodeFileName(project.design.name))
}

export function downloadToolpathDxf(size: ExportSize) {
  const { project, tp } = fresh()
  downloadText(toolpathDxf(tp, project, size), `${exportStem(project)}_toolpath${sizeTag(size)}.dxf`, 'application/dxf')
}

export function downloadPreviewStl(size: ExportSize) {
  const { project, tp } = fresh()
  downloadBlob(stl(beadStl(tp, project, size)), `${exportStem(project)}_preview${sizeTag(size)}.stl`)
}

export function downloadModelStl(size: ExportSize) {
  const project = useStore.getState().project
  downloadBlob(stl(vaseStl(makeSurface(project), project, size)), `${exportStem(project)}_model${sizeTag(size)}.stl`)
}

export async function downloadPdf() {
  const { project, tp } = fresh()
  const { saveReport } = await import('../io/report')
  await saveReport(project, tp)
}

/** Everything in one zip: G-code, PDF report, DXF toolpath, both STLs (at `size`) and the session file. */
export async function downloadAll(size: ExportSize) {
  const { project, tp } = fresh()
  if (!confirmErrors(tp)) return
  const now = new Date()
  const stem = exportStem(project, now)
  const enc = new TextEncoder()
  const [{ zipSync }, { makeReport }] = await Promise.all([import('fflate'), import('../io/report')])
  const report = await makeReport(project, tp, now)
  const tag = sizeTag(size)
  const files: Record<string, Uint8Array> = {
    [`${stem}.gcode`]: enc.encode(generateGcode(project, tp)),
    [report.name]: new Uint8Array(await report.blob.arrayBuffer()),
    [`${stem}_toolpath${tag}.dxf`]: enc.encode(toolpathDxf(tp, project, size)),
    [`${stem}_preview${tag}.stl`]: beadStl(tp, project, size),
    [`${stem}_model${tag}.stl`]: vaseStl(makeSurface(project), project, size),
    [`${stem}.mudwire`]: enc.encode(serializeSession(project, useStore.getState().view)),
  }
  const zip = zipSync(files, { level: 6, mtime: now })
  downloadBlob(new Blob([zip as BlobPart], { type: 'application/zip' }), `${stem}_pack.zip`)
}
