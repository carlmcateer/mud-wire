import { describe, expect, it } from 'vitest'
import {
  distanceParams,
  distanceToolpath,
  expectedMass,
  kFromMass,
  lineMatrixToolpath,
  matrixParams,
  presetCode,
  sanitizeLog,
  steps,
  suggestPreset,
  towerParams,
  towerToolpath,
  type CalibSetup,
  type LogEntry,
} from './calibration'
import { defaultDesign, defaultPrint, nozzlePreset } from './defaults'
import { generateGcode } from './gcode'
import { MoveKind } from './toolpath'

const setup = (nozzle = 6): CalibSetup => ({ printerId: 'wasp40100', print: { ...defaultPrint(), ...nozzlePreset(nozzle) } })

/** E per mm of each printed move of a kind. */
function ePerMm(tp: ReturnType<typeof towerToolpath>['tp'], i: number) {
  const d = Math.hypot(tp.pos[i * 3] - tp.pos[i * 3 - 3], tp.pos[i * 3 + 1] - tp.pos[i * 3 - 2], tp.pos[i * 3 + 2] - tp.pos[i * 3 - 1])
  return tp.e[i] / d
}

describe('calibration kit', () => {
  it('steps include both ends', () => {
    expect(steps(0.8, 1.2, 0.05)).toEqual([0.8, 0.85, 0.9, 0.95, 1, 1.05, 1.1, 1.15, 1.2])
    expect(steps(1200, 400, 200)).toEqual([1200, 1000, 800, 600, 400])
  })

  it('a flow tower steps E per mm band by band at one feed', () => {
    const s = setup(6)
    const p = { ...towerParams('flow', 6), from: 0.9, to: 1.1, step: 0.1, layersPerBand: 3 }
    const { tp, items } = towerToolpath(s, p)
    expect(items.map((b) => b.flow)).toEqual([0.9, 1, 1.1])
    expect(tp.warnings.filter((w) => w.level === 'error')).toEqual([])
    const base = s.print.extrusionK * s.print.layerHeight * 6
    const walls: number[] = []
    for (let i = 1; i < tp.count; i++) if (tp.kind[i] === MoveKind.Wall) walls.push(i)
    const perBand = walls.length / 3
    for (let band = 0; band < 3; band++) {
      // Away from the band-start bump.
      const i = walls[Math.floor(band * perBand + perBand / 2)]
      expect(ePerMm(tp, i) / base).toBeCloseTo(items[band].flow, 2)
      expect(tp.feed[i]).toBe(s.print.feedrate)
    }
    // Three laps a band, one layer a lap.
    expect(tp.stats.height).toBeCloseTo(s.print.firstLayerHeight + 9 * s.print.layerHeight, 3)
    const g = generateGcode({ design: { ...defaultDesign(), name: 'tower' }, print: s.print }, tp)
    expect(g).toContain('; Band 2: flow 1')
    expect(g).toContain('; Band 3: flow 1.1')
  })

  it('a feed tower steps the feed and keeps the flow', () => {
    const { tp, items } = towerToolpath(setup(4), { ...towerParams('feed', 4), from: 500, to: 900, step: 200 })
    expect(items.map((b) => b.feed)).toEqual([500, 700, 900])
    const feeds = new Set<number>()
    for (let i = 1; i < tp.count; i++) if (tp.kind[i] === MoveKind.Wall) feeds.add(tp.feed[i])
    expect([...feeds]).toEqual([500, 700, 900])
  })

  it('the line matrix has one line per feed × flow and warns when it is wider than the bed', () => {
    const s = setup(6)
    const { tp, items } = lineMatrixToolpath(s, matrixParams(6))
    expect(items).toHaveLength(12)
    expect(items[0]).toMatchObject({ label: 'A1', feed: 500, flow: 0.9 })
    expect(items[11]).toMatchObject({ label: 'C4', feed: 900, flow: 1.2 })
    expect(tp.warnings).toEqual([])
    const wide = lineMatrixToolpath(s, { ...matrixParams(6), flows: [0.8, 0.9, 1, 1.1, 1.2, 1.3], length: 120 })
    expect(wide.tp.warnings.some((w) => w.level === 'error')).toBe(true)
  })

  it('the distance test pushes E for its length at flow 1, and k comes back from the mass', () => {
    const s = setup(8)
    const dp = distanceParams()
    const { tp } = distanceToolpath(s, dp)
    const len = dp.length * dp.passes + 8 * 2.5 * (dp.passes - 1)
    expect(tp.stats.printLength).toBeCloseTo(len, 3)
    expect(tp.stats.totalE).toBeCloseTo(len * s.print.extrusionK * s.print.layerHeight * 8, 3)
    const m = expectedMass(tp.stats.totalE, s.print.extrusionK, dp.density)
    expect(kFromMass(tp.stats.totalE, m, dp.density)).toBeCloseTo(s.print.extrusionK, 6)
    // Twice the clay than expected: k was twice too small.
    expect(kFromMass(tp.stats.totalE, m * 2, dp.density)).toBeCloseTo(s.print.extrusionK / 2, 6)
  })

  it('suggests a preset from the newest results, converting flow to the measured k', () => {
    const e = (o: Partial<LogEntry>): LogEntry => ({
      id: Math.random().toString(36),
      date: '2026-12-15T10:00:00Z',
      test: 'flowTower',
      nozzle: 6,
      layerHeight: 2.6,
      kUsed: 0.0175,
      flowUsed: 1,
      feedUsed: 700,
      clay: '',
      notes: '',
      ...o,
    })
    const log = [
      e({ test: 'flowTower', flow: 1.2, date: '2026-12-14T10:00:00Z' }),
      e({ test: 'flowTower', flow: 1.1, date: '2026-12-15T10:00:00Z' }),
      e({ test: 'feedTower', feed: 900 }),
      e({ test: 'distance', k: 0.0154, date: '2026-12-16T10:00:00Z', layerHeight: 2.4 }),
      e({ nozzle: 4, test: 'matrix', flow: 0.9, feed: 500 }),
    ]
    const s = suggestPreset(6, log)!
    expect(s.row).toMatchObject({ nozzle: 6, tested: true, feedrate: 900, extrusionK: 0.0154, layerHeight: 2.4 })
    // 0.0175 × 1.1 of clay judged right = 0.0154 × 1.25.
    expect(s.row.flow).toBe(1.25)
    expect(presetCode(s.row)).toContain('nozzle: 6, tested: true')
    expect(suggestPreset(5, log)).toBeNull()
    expect(suggestPreset(4, log)!.row).toMatchObject({ flow: 0.9, feedrate: 500 })
    expect(suggestPreset(4, log)!.row.extrusionK).toBeUndefined()
  })

  it('sanitizes a loaded log', () => {
    const ok = { id: 'a', date: '2026-12-15T10:00:00Z', test: 'matrix', nozzle: 6, layerHeight: 2.6, kUsed: 0.0175, flowUsed: 1, feedUsed: 700, flow: 1.1, feed: 900, clay: 'Grey', notes: '' }
    const out = sanitizeLog([ok, { ...ok, test: 'nope' }, { ...ok, nozzle: -1 }, null, 'x', { ...ok, flow: 99 }])
    expect(out).toHaveLength(2)
    expect(out[1].flow).toBeUndefined()
    expect(sanitizeLog('junk')).toEqual([])
  })
})
