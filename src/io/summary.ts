import { formatDuration } from '../core/gcode'
import { getPrinter } from '../core/printers'
import type { Toolpath } from '../core/toolpath'
import type { Project } from '../core/types'
import { TEXTURES } from '../core/textures'

export type SummaryRow = [label: string, value: string, strong?: boolean]

/** Print summary shared by the Review tab and the PDF report. */
export function summaryRows(project: Project, tp: Toolpath): SummaryRow[] {
  const { design, print } = project
  const s = tp.stats
  const shrink = Math.min(Math.max(design.shrinkage, 0), 50) / 100
  const fired = (v: number) => (v * (1 - shrink)).toFixed(0)
  const tex = TEXTURES.find((t) => t.id === design.texture.type)
  const source = design.source === 'mesh' ? `Imported mesh (${design.mesh?.name ?? ''})` : design.source === 'section' ? `Extruded section (${design.section?.name ?? ''})` : 'Revolved profile'
  return [
    ['Nozzle needed', `${print.nozzle} mm`, true],
    ['Printer', getPrinter(design.printerId).name],
    ['Form', source],
    ['Fired size', `${fired(s.height)} mm tall · Ø${fired(s.maxDiameter)} mm`],
    ['Printed size', `${s.height.toFixed(0)} mm tall · Ø${s.maxDiameter.toFixed(0)} mm`],
    ['Shrinkage', `${design.shrinkage}%`],
    ...(s.baseDiameter > s.maxDiameter + 1 ? ([['Base (printed)', `Ø${s.baseDiameter.toFixed(0)} mm — trim back after printing`]] as SummaryRow[]) : []),
    ['Layer height', `${print.layerHeight} mm`],
    ['Feedrate · flow', `${print.feedrate} mm/min · ${print.flow}×`],
    [
      'Base',
      print.baseLayers > 0
        ? `${print.baseLayers} layers · ${print.basePattern === 'alternate' ? 'rings + lines' : 'rings'} · ${print.baseMode === 'oversized' ? `oversized +${print.baseMargin} mm` : 'fitted'}`
        : 'open bottom',
    ],
    ['Texture', design.texture.type === 'none' ? 'none' : `${tex?.label ?? design.texture.type} · ${design.texture.amplitude} mm × ${design.texture.count}`],
    ['Revolutions', `${s.revolutions.toFixed(0)} + ${s.baseLayers} base`],
    ['Print time', formatDuration(s.time)],
    ['Path length', `${(s.printLength / 1000).toFixed(1)} m`],
    ['Clay (approx.)', `${(s.volume / 1000).toFixed(2)} L · ${((s.volume * 1.9) / 1000).toFixed(1)} kg`],
  ]
}
