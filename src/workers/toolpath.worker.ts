import { generateToolpath } from '../core/toolpath'
import type { Project } from '../core/types'

// Computes toolpaths off the UI thread. Each request carries an id; only the newest matters.
self.onmessage = (e: MessageEvent<{ id: number; project: Project }>) => {
  const { id, project } = e.data
  try {
    const tp = generateToolpath(project)
    ;(self as unknown as Worker).postMessage({ id, tp }, [tp.pos.buffer, tp.e.buffer, tp.feed.buffer, tp.kind.buffer, tp.time.buffer, ...(tp.collisions ? [tp.collisions.depth.buffer] : [])])
  } catch (err) {
    ;(self as unknown as Worker).postMessage({ id, error: err instanceof Error ? err.message : String(err) })
  }
}
