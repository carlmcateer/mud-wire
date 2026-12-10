import { useEffect, useRef, useState } from 'react'
import { Pause, Play, SkipBack } from 'lucide-react'
import { formatDuration } from '../core/gcode'
import type { Toolpath } from '../core/toolpath'

const SPEEDS = [10, 50, 200, 1000]

function findIndex(time: Float32Array, t: number) {
  let lo = 0
  let hi = time.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (time[mid] < t) lo = mid + 1
    else hi = mid
  }
  return lo
}

/** Simulated print playback over a toolpath: returns the move index reached and the controls' state. */
export function usePlayback(tp: Toolpath) {
  const total = tp.stats.time
  const [frac, setFrac] = useState(1)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(200)
  const raf = useRef(0)

  useEffect(() => {
    if (!playing) return
    let last = performance.now()
    const tick = (now: number) => {
      const dt = (now - last) / 1000
      last = now
      setFrac((f) => {
        const next = f + (dt * speed) / Math.max(total, 1)
        if (next >= 1) {
          setPlaying(false)
          return 1
        }
        return next
      })
      raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf.current)
  }, [playing, speed, total])

  const upto = frac >= 1 ? tp.count - 1 : findIndex(tp.time, frac * total)
  return { frac, setFrac, playing, setPlaying, speed, setSpeed, upto, total }
}

export function PlaybackBar({ pb, tp, layerHeight }: { pb: ReturnType<typeof usePlayback>; tp: Toolpath; layerHeight: number }) {
  const { frac, setFrac, playing, setPlaying, speed, setSpeed, upto, total } = pb
  const z = tp.pos[Math.min(upto, tp.count - 1) * 3 + 2] ?? 0
  const layer = Math.max(0, Math.floor(z / layerHeight + 1e-6))
  return (
    <div className="absolute inset-x-2 bottom-2 mx-auto flex max-w-3xl items-center gap-2 rounded-xl md:inset-x-4 md:bottom-4 md:gap-3 border border-line bg-panel/90 px-3 py-2 shadow-lg backdrop-blur">
      <button
        type="button"
        title="Restart"
        onClick={() => {
          setFrac(0)
          setPlaying(true)
        }}
        className="rounded-md p-1.5 text-muted hover:bg-panel-2 hover:text-fg"
      >
        <SkipBack size={16} />
      </button>
      <button
        type="button"
        title={playing ? 'Pause' : 'Play'}
        onClick={() => {
          if (!playing && frac >= 1) setFrac(0)
          setPlaying(!playing)
        }}
        className="rounded-full bg-accent p-2 text-accent-fg hover:brightness-110"
      >
        {playing ? <Pause size={16} /> : <Play size={16} />}
      </button>
      <input
        type="range"
        aria-label="Toolpath progress"
        min={0}
        max={1000}
        value={Math.round(frac * 1000)}
        onChange={(e) => {
          setPlaying(false)
          setFrac(Number(e.target.value) / 1000)
        }}
        className="h-1.5 flex-1 cursor-pointer"
      />
      <div className="shrink-0 whitespace-nowrap text-right text-[11px] leading-tight tabular-nums text-muted sm:w-44">
        <div>
          <span className="hidden sm:inline">Layer {layer} · </span>Z {z.toFixed(1)} mm
        </div>
        <div className="hidden sm:block">
          {formatDuration(frac * total)} / {formatDuration(total)}
        </div>
      </div>
      <select
        value={speed}
        onChange={(e) => setSpeed(Number(e.target.value))}
        title="Simulation speed"
        className="rounded-md border border-line bg-panel-2 px-1.5 py-1 text-xs outline-none"
      >
        {SPEEDS.map((s) => (
          <option key={s} value={s}>
            {s}×
          </option>
        ))}
      </select>
    </div>
  )
}
