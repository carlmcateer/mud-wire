import { Download, Film, Loader2, Share2, X as Close } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { downloadBlob } from '../core/gcode'
import { makeSurface } from '../core/surface'
import type { Toolpath } from '../core/toolpath'
import type { Project } from '../core/types'
import { useStore } from '../state/store'
import { Button } from './controls'

const APP_URL = 'https://carlmcateer.github.io/mud-wire/'

type Job = { state: 'idle' } | { state: 'rendering'; progress: number } | { state: 'done'; file: File; url: string }

/** Review → Present: render the showcase as a 9:16 social video, then download or share it. */
export function VideoPanel({ project, tp }: { project: Project; tp: Toolpath }) {
  const notify = useStore((s) => s.notify)
  const surface = useMemo(() => makeSurface(project), [project])
  const [job, setJob] = useState<Job>({ state: 'idle' })
  const abort = useRef<AbortController | null>(null)
  const name = project.design.name || 'Untitled vase'
  const caption = `${name}, a clay 3D print made with Mud Wire by batchsizezero.com`

  // A new design makes the last video stale; free its memory.
  useEffect(() => {
    abort.current?.abort()
    setJob((j) => {
      if (j.state === 'done') URL.revokeObjectURL(j.url)
      return { state: 'idle' }
    })
  }, [project, tp])
  useEffect(() => () => abort.current?.abort(), [])

  const make = async () => {
    const ac = new AbortController()
    abort.current = ac
    setJob({ state: 'rendering', progress: 0 })
    try {
      const { renderShowcaseVideo } = await import('../io/video')
      const file = await renderShowcaseVideo(project, surface, tp, (progress) => !ac.signal.aborted && setJob({ state: 'rendering', progress }), ac.signal)
      if (ac.signal.aborted) return
      setJob({ state: 'done', file, url: URL.createObjectURL(file) })
    } catch (err) {
      if (ac.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        setJob({ state: 'idle' })
        return
      }
      setJob({ state: 'idle' })
      notify({ kind: 'error', text: `Could not make the video: ${err instanceof Error ? err.message : String(err)}` })
    }
  }

  const file = job.state === 'done' ? job.file : null
  const canShareFile = !!file && typeof navigator !== 'undefined' && !!navigator.canShare?.({ files: [file] })
  const share = async () => {
    if (!file) return
    try {
      await navigator.share({ files: [file], title: name, text: `${caption} ${APP_URL}` })
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) notify({ kind: 'error', text: 'Sharing failed — download the video instead.' })
    }
  }
  const enc = encodeURIComponent
  const links = [
    { label: 'X', href: `https://x.com/intent/post?text=${enc(caption)}&url=${enc(APP_URL)}` },
    { label: 'LinkedIn', href: `https://www.linkedin.com/sharing/share-offsite/?url=${enc(APP_URL)}` },
    { label: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${enc(APP_URL)}` },
    { label: 'Bluesky', href: `https://bsky.app/intent/compose?text=${enc(`${caption} ${APP_URL}`)}` },
  ]

  if (job.state === 'rendering')
    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] text-muted">
          <span className="flex items-center gap-1.5">
            <Loader2 size={12} className="animate-spin" /> Rendering video… {Math.round(job.progress * 100)}%
          </span>
          <button type="button" className="flex items-center gap-0.5 hover:text-fg" onClick={() => abort.current?.abort()}>
            <Close size={12} /> Cancel
          </button>
        </div>
        <div className="h-1 overflow-hidden rounded-full bg-line">
          <div className="h-full bg-accent transition-[width]" style={{ width: `${job.progress * 100}%` }} />
        </div>
      </div>
    )

  if (job.state === 'done')
    return (
      <div className="space-y-2">
        <div className="flex gap-2.5">
          <video src={job.url} className="aspect-[9/16] w-16 shrink-0 rounded-md border border-line bg-black object-cover" autoPlay muted loop playsInline />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <Button className="w-full" variant="primary" onClick={() => downloadBlob(job.file, job.file.name)}>
              <Download size={14} /> Download video
            </Button>
            {canShareFile && (
              <Button className="w-full" onClick={share} help="review.share">
                <Share2 size={14} /> Share…
              </Button>
            )}
            <button type="button" className="text-left text-[11px] text-muted underline hover:text-fg" onClick={make}>
              Render again
            </button>
          </div>
        </div>
        {!canShareFile && (
          <div>
            <div className="mb-1 text-[11px] text-muted">Post the link — the video downloads so you can attach it:</div>
            <div className="flex flex-wrap gap-1.5">
              {links.map((l) => (
                <a
                  key={l.label}
                  href={l.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => downloadBlob(job.file, job.file.name)}
                  className="rounded-md border border-line px-2 py-1 text-xs hover:border-accent hover:text-accent"
                >
                  {l.label}
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    )

  return (
    <>
      <Button className="w-full" disabled={tp.count < 2} onClick={make} help="review.video">
        <Film size={14} /> Make video (9:16)
      </Button>
      <p className="text-[11px] leading-snug text-muted">
        One loop of the showcase as a 1080 × 1920 MP4 for Reels, TikTok and Shorts, with the batchsizezero logo and the project link.
      </p>
    </>
  )
}
