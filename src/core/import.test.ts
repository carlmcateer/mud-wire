import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { polarize, sectionRadius, type Loop } from './outline'
import { parseDxf } from '../import/dxf'
import { buildMeshData, decodeGrid, encodeGrid, parseStl, resampleMesh } from '../import/mesh'
import { parseSession, serializeSession } from '../io/session'
import { defaultProject as baseDefaultProject } from './defaults'
import { makeSurface } from './surface'
import { generateToolpath } from './toolpath'

/** The settings these tests were written against (before the first-run defaults followed the test print). */
function defaultProject() {
  const p = baseDefaultProject()
  p.design.shrinkage = 0
  p.print.nozzle = 4
  p.print.baseSpacing = 4
  p.print.baseFlow = 0.75
  p.print.basePattern = 'concentric'
  return p
}


const circle = (r: number, n = 200, cx = 0, cy = 0): Loop =>
  Array.from({ length: n + 1 }, (_, i) => [cx + r * Math.cos((i / n) * Math.PI * 2), cy + r * Math.sin((i / n) * Math.PI * 2)])

/** Triangle soup for a closed cylinder wall of radius r, height h. */
function cylinderSoup(r: number, h: number, n = 96, rows = 20): Float32Array {
  const out: number[] = []
  const P = (i: number, j: number) => [r * Math.cos((i / n) * Math.PI * 2), r * Math.sin((i / n) * Math.PI * 2), (h * j) / rows]
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < n; i++) {
      const a = P(i, j), b = P(i + 1, j), c = P(i, j + 1), d = P(i + 1, j + 1)
      out.push(...a, ...b, ...d, ...a, ...d, ...c)
    }
  return new Float32Array(out)
}

describe('outline → polar section', () => {
  it('a circle (off-centre) gives a constant radius', () => {
    const { radii } = polarize([circle(30, 300, 50, 80)])
    expect(Math.min(...radii)).toBeGreaterThan(0.999)
  })

  it('a square has corners √2 further out than its edges', () => {
    const sq: Loop = [[-10, -10], [10, -10], [10, 10], [-10, 10], [-10, -10]]
    const { radii } = polarize([sq])
    expect(sectionRadius(radii, Math.PI / 4)).toBeCloseTo(1, 3)
    expect(sectionRadius(radii, 0)).toBeCloseTo(1 / Math.SQRT2, 3)
  })

  it('uses the largest of several shapes', () => {
    const { radii, warnings } = polarize([circle(5, 100, 100, 100), circle(40)])
    expect(Math.min(...radii)).toBeGreaterThan(0.99)
    expect(warnings.join(' ')).toMatch(/largest/)
  })
})

describe('DXF', () => {
  it('reads a rounded-square LWPOLYLINE with bulges', () => {
    const loops = parseDxf(readFileSync(new URL('../../samples/rounded-square-section.dxf', import.meta.url), 'utf8'))
    const { radii } = polarize(loops)
    // Corner at 45°: distance to the corner arc vs. the edge midpoint (50).
    const corner = 35 * Math.SQRT2 + 15
    expect(sectionRadius(radii, Math.PI / 4)).toBeCloseTo(1, 2)
    expect(sectionRadius(radii, 0)).toBeCloseTo(50 / corner, 2)
  })

  it('chains LINE entities and reads CIRCLEs', () => {
    const dxf = [
      '0', 'SECTION', '2', 'ENTITIES',
      '0', 'LINE', '8', '0', '10', '0', '20', '0', '11', '10', '21', '0',
      '0', 'LINE', '8', '0', '10', '10', '20', '0', '11', '10', '21', '10',
      '0', 'LINE', '8', '0', '10', '0', '20', '10', '11', '10', '21', '10',
      '0', 'LINE', '8', '0', '10', '0', '20', '10', '11', '0', '21', '0',
      '0', 'CIRCLE', '8', '0', '10', '100', '20', '100', '40', '2',
      '0', 'ENDSEC', '0', 'EOF',
    ].join('\n')
    const loops = parseDxf(dxf)
    const { radii } = polarize(loops)
    expect(sectionRadius(radii, 0)).toBeCloseTo(1 / Math.SQRT2, 2)
  })
})

describe('mesh import', () => {
  it('resamples a cylinder to its radius and height', () => {
    const { grid } = resampleMesh(cylinderSoup(50, 120), 120, 360, 60)
    for (const r of grid) expect(Math.abs(r - 50)).toBeLessThan(0.5)
  })

  it('round-trips the grid encoding', () => {
    const g = new Float32Array([1.5, 2.25, 3, 400.125])
    expect(Array.from(decodeGrid(encodeGrid(g)))).toEqual(Array.from(g))
  })

  it('reads the sample STL and drives the toolpath', async () => {
    const buf = readFileSync(new URL('../../samples/wavy-vase.stl', import.meta.url))
    const raw = await parseStl(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), 'wavy-vase.stl')
    const { mesh } = buildMeshData(raw, { up: 'z', scale: 1 })
    expect(mesh.height).toBeCloseTo(180, 0)
    const p = defaultProject()
    p.design.source = 'mesh'
    p.design.mesh = mesh
    const tp = generateToolpath(p)
    expect(tp.stats.height).toBeCloseTo(180, 0)
    expect(tp.stats.maxDiameter).toBeGreaterThan(100)
    expect(tp.stats.maxDiameter).toBeLessThan(140)
  })

  it('Y-up files are stood upright', async () => {
    const soup = cylinderSoup(20, 100)
    const yUp = new Float32Array(soup.length)
    for (let i = 0; i < soup.length; i += 3) {
      yUp[i] = soup[i]
      yUp[i + 1] = soup[i + 2]
      yUp[i + 2] = -soup[i + 1]
    }
    const { mesh } = buildMeshData({ name: 'y.stl', triangles: yUp }, { up: 'y', scale: 1 })
    expect(mesh.height).toBeCloseTo(100, 1)
  })
})

describe('section surface', () => {
  it('the profile radius sets the widest point of the section', () => {
    const p = defaultProject()
    p.design.points = [
      { z: 0, r: 60, w: 1 },
      { z: 100, r: 60, w: 1 },
    ]
    p.design.source = 'section'
    p.design.section = { name: 'sq', ...polarize([[[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]]]) }
    const s = makeSurface(p)
    expect(s.radius(Math.PI / 4, 50)).toBeCloseTo(60, 1)
    expect(s.radius(0, 50)).toBeCloseTo(60 / Math.SQRT2, 1)
  })
})

describe('session files', () => {
  it('round-trips the whole project, including imports', () => {
    const p = defaultProject()
    p.design.name = 'Test pot'
    p.print.layerHeight = 2.2
    p.design.section = { name: 'c.svg', radii: new Array(360).fill(1), aspect: 1 }
    p.design.source = 'section'
    const back = parseSession(serializeSession(p, '3d'))
    expect(back.project).toEqual(p)
    expect(back.view).toBe('3d')
  })

  it('opens v0.1 design files', () => {
    const p = defaultProject()
    const old = JSON.stringify({ app: 'mud-path', version: '0.1.0', project: { design: { ...p.design, source: undefined, section: undefined, mesh: undefined }, print: p.print } })
    expect(parseSession(old).project.design.source).toBe('revolve')
  })

  it('rejects other files', () => {
    expect(() => parseSession('{"hello": 1}')).toThrow(/not a Mud Wire/)
    expect(() => parseSession('G1 X0')).toThrow(/not a Mud Wire/)
  })
})
