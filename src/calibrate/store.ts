import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import {
  distanceParams,
  matrixParams,
  sanitizeLog,
  towerParams,
  type CalibTestKind,
  type DistanceParams,
  type LogEntry,
  type MatrixParams,
  type TowerParams,
} from '../core/calibration'
import { defaultPrint, nozzlePreset, sanitizePrint } from '../core/defaults'
import { PRINTERS } from '../core/printers'
import type { PrintSettings } from '../core/types'

/** The calibration kit's own saved state (never the editor's design). The preview build keeps its own copy. */
export const CALIB_KEY = typeof __PREVIEW__ !== 'undefined' && __PREVIEW__ ? 'mud-wire-preview-calibration-v1' : 'mud-wire-calibration-v1'

export const TESTS: CalibTestKind[] = ['flowTower', 'feedTower', 'matrix', 'distance']

interface CalibState {
  printerId: string
  print: PrintSettings
  clay: string
  test: CalibTestKind
  flowTower: TowerParams
  feedTower: TowerParams
  matrix: MatrixParams
  distance: DistanceParams
  log: LogEntry[]
  setPrinter: (id: string) => void
  /** Load a nozzle's preset into the test settings. */
  setNozzle: (n: number) => void
  updatePrint: (p: Partial<PrintSettings>) => void
  setClay: (c: string) => void
  setTest: (t: CalibTestKind) => void
  setFlowTower: (p: Partial<TowerParams>) => void
  setFeedTower: (p: Partial<TowerParams>) => void
  setMatrix: (p: Partial<MatrixParams>) => void
  setDistance: (p: Partial<DistanceParams>) => void
  addEntry: (e: LogEntry) => void
  removeEntry: (id: string) => void
  /** Merge entries from a file (same id: the file's copy wins). Returns how many were added or replaced. */
  importLog: (raw: unknown) => number
}

const fresh = (n = 6) => ({ ...defaultPrint(), ...nozzlePreset(n) })
const clamp = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(Math.max(v, lo), hi) : d)

function sanitizeTower(raw: unknown, d: TowerParams): TowerParams {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Partial<TowerParams>
  const hi = d.variable === 'flow' ? 3 : 10000
  return {
    variable: d.variable,
    from: clamp(o.from, 0.01, hi, d.from),
    to: clamp(o.to, 0.01, hi, d.to),
    step: clamp(o.step, 0.001, hi, d.step),
    layersPerBand: Math.round(clamp(o.layersPerBand, 1, 20, d.layersPerBand)),
    diameter: clamp(o.diameter, 20, 400, d.diameter),
  }
}

const numList = (v: unknown, lo: number, hi: number, d: number[]) => {
  const l = Array.isArray(v) ? v.filter((x): x is number => typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi).slice(0, 12) : []
  return l.length ? l : d
}

export const useCalib = create<CalibState>()(
  persist(
    (set) => ({
      printerId: PRINTERS[0].id,
      print: fresh(),
      clay: '',
      test: 'flowTower',
      flowTower: towerParams('flow', 6),
      feedTower: towerParams('feed', 6),
      matrix: matrixParams(6),
      distance: distanceParams(),
      log: [],
      setPrinter: (printerId) => set({ printerId }),
      setNozzle: (n) =>
        set((s) => ({
          print: sanitizePrint({ ...s.print, ...nozzlePreset(n) }),
          flowTower: { ...s.flowTower, diameter: towerParams('flow', n).diameter },
          feedTower: { ...s.feedTower, diameter: towerParams('feed', n).diameter },
          matrix: { ...s.matrix, gap: matrixParams(n).gap },
        })),
      updatePrint: (p) => set((s) => ({ print: sanitizePrint({ ...s.print, ...p }) })),
      setClay: (clay) => set({ clay: clay.slice(0, 80) }),
      setTest: (test) => set({ test }),
      setFlowTower: (p) => set((s) => ({ flowTower: sanitizeTower({ ...s.flowTower, ...p }, s.flowTower) })),
      setFeedTower: (p) => set((s) => ({ feedTower: sanitizeTower({ ...s.feedTower, ...p }, s.feedTower) })),
      setMatrix: (p) => set((s) => ({ matrix: { ...s.matrix, ...p } })),
      setDistance: (p) => set((s) => ({ distance: { ...s.distance, ...p } })),
      addEntry: (e) => set((s) => ({ log: [e, ...s.log] })),
      removeEntry: (id) => set((s) => ({ log: s.log.filter((e) => e.id !== id) })),
      importLog: (raw) => {
        const items = sanitizeLog(Array.isArray(raw) ? raw : (raw as { log?: unknown })?.log)
        set((s) => {
          const ids = new Set(items.map((e) => e.id))
          return { log: [...items, ...s.log.filter((e) => !ids.has(e.id))].sort((a, b) => Date.parse(b.date) - Date.parse(a.date)) }
        })
        return items.length
      },
    }),
    {
      name: CALIB_KEY,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ printerId: s.printerId, print: s.print, clay: s.clay, test: s.test, flowTower: s.flowTower, feedTower: s.feedTower, matrix: s.matrix, distance: s.distance, log: s.log }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<CalibState>
        const n = typeof p.print?.nozzle === 'number' ? p.print.nozzle : 6
        const m = (p.matrix ?? {}) as Partial<MatrixParams>
        const dd = distanceParams()
        const dp = (p.distance ?? {}) as Partial<DistanceParams>
        return {
          ...current,
          printerId: PRINTERS.some((q) => q.id === p.printerId) ? p.printerId! : current.printerId,
          print: p.print ? sanitizePrint(p.print) : current.print,
          clay: typeof p.clay === 'string' ? p.clay.slice(0, 80) : '',
          test: TESTS.includes(p.test as CalibTestKind) ? (p.test as CalibTestKind) : current.test,
          flowTower: sanitizeTower(p.flowTower, towerParams('flow', n)),
          feedTower: sanitizeTower(p.feedTower, towerParams('feed', n)),
          matrix: {
            feeds: numList(m.feeds, 1, 10000, matrixParams(n).feeds),
            flows: numList(m.flows, 0.05, 3, matrixParams(n).flows),
            length: clamp(m.length, 10, 300, matrixParams(n).length),
            gap: clamp(m.gap, 2, 100, matrixParams(n).gap),
          },
          distance: { length: clamp(dp.length, 20, 380, dd.length), passes: Math.round(clamp(dp.passes, 1, 40, dd.passes)), density: clamp(dp.density, 0.5, 5, dd.density) },
          log: sanitizeLog(p.log),
        }
      },
    },
  ),
)
