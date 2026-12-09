import { useEffect, useRef, useState } from 'react'
import { generateToolpath, type Toolpath } from '../core/toolpath'
import type { Project } from '../core/types'

/**
 * The toolpath for a project, computed in a Web Worker so editing stays smooth.
 * The first result is computed synchronously; afterwards the last finished result is shown
 * until the newest one arrives. `busy` is true while a newer result is pending.
 */
export function useToolpath(project: Project): { tp: Toolpath; busy: boolean } {
  const [tp, setTp] = useState<Toolpath>(() => generateToolpath(project))
  const [busy, setBusy] = useState(false)
  const worker = useRef<Worker | null>(null)
  const latest = useRef(0)
  const inFlight = useRef(false)
  const queued = useRef<Project | null>(null)
  const first = useRef(true)

  useEffect(() => {
    let w: Worker | null = null
    inFlight.current = false
    queued.current = null
    try {
      w = new Worker(new URL('../workers/toolpath.worker.ts', import.meta.url), { type: 'module' })
    } catch {
      w = null // fall back to the main thread
    }
    worker.current = w
    if (w)
      w.onmessage = (e: MessageEvent<{ id: number; tp?: Toolpath; error?: string }>) => {
        inFlight.current = false
        if (e.data.tp && e.data.id === latest.current) setTp(e.data.tp)
        if (e.data.error) console.error('Toolpath failed:', e.data.error)
        const next = queued.current
        if (next) {
          queued.current = null
          send(next)
        } else setBusy(false)
      }
    return () => w?.terminate()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const send = (p: Project) => {
    const w = worker.current
    latest.current++
    if (!w) {
      setTp(generateToolpath(p))
      setBusy(false)
      return
    }
    inFlight.current = true
    w.postMessage({ id: latest.current, project: p })
  }

  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    setBusy(true)
    // While one job runs, keep only the newest pending request.
    if (inFlight.current) queued.current = project
    else send(project)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project])

  return { tp, busy }
}
