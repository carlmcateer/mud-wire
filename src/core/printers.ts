import type { Printer } from './types'

export const PRINTERS: Printer[] = [
  { id: 'wasp40100', name: 'WASP 40100 LDM', diameter: 400, height: 1000, shelfHeight: 450 },
  { id: 'wasp2040', name: 'WASP 2040 Clay', diameter: 200, height: 400 },
]

export function getPrinter(id: string): Printer {
  return PRINTERS.find((p) => p.id === id) ?? PRINTERS[0]
}
