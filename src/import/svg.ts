import type { Loop, Pt } from '../core/outline'

/**
 * Parse an SVG into 2D loops (browser only — uses the DOM's geometry APIs).
 * Every path/shape is sampled along its length; subpaths are split where the sampled points jump.
 */
export function parseSvg(text: string): Loop[] {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml')
  if (doc.querySelector('parsererror') || doc.documentElement.nodeName.toLowerCase() !== 'svg')
    throw new Error('Could not read the SVG file.')
  const svg = document.importNode(doc.documentElement, true) as unknown as SVGSVGElement
  const host = document.createElement('div')
  host.style.cssText = 'position:fixed;left:-10000px;top:0;width:1000px;height:1000px;visibility:hidden;pointer-events:none'
  host.appendChild(svg)
  document.body.appendChild(host)
  try {
    const rootInv = svg.getScreenCTM()?.inverse()
    const loops: Loop[] = []
    const els = svg.querySelectorAll<SVGGeometryElement>('path, polygon, polyline, rect, circle, ellipse, line')
    els.forEach((el) => {
      if (el.closest('defs, clipPath, mask, symbol, pattern')) return
      let total = 0
      try {
        total = el.getTotalLength()
      } catch {
        return
      }
      if (!(total > 0)) return
      const m = rootInv && el.getScreenCTM() ? rootInv.multiply(el.getScreenCTM()!) : null
      const n = Math.min(6000, Math.max(200, Math.ceil(total / 0.5)))
      const step = total / n
      let cur: Pt[] = []
      let prev: Pt | null = null
      for (let i = 0; i <= n; i++) {
        let p = el.getPointAtLength(step * i)
        if (m) p = p.matrixTransform(m)
        const q: Pt = [p.x, -p.y]
        if (prev && Math.hypot(q[0] - prev[0], q[1] - prev[1]) > step * 4 * (m ? Math.max(Math.abs(m.a), Math.abs(m.d), 1) : 1)) {
          if (cur.length > 2) loops.push(cur)
          cur = []
        }
        cur.push(q)
        prev = q
      }
      if (cur.length > 2) loops.push(cur)
    })
    if (!loops.length) throw new Error('No shapes found in the SVG.')
    return loops
  } finally {
    host.remove()
  }
}
