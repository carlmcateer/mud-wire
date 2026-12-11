import { useEffect } from 'react'
import { APP_VERSION } from '../core/gcode'
import { DOCS_LIVE } from '../help/topics'
import { useStore } from '../state/store'

const formatDate = (iso: string) => {
  const d = new Date(`${iso}T12:00:00`)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })
}

/** Minimal About card: name, designer, version, last updated. */
export function About({ onClose }: { onClose: () => void }) {
  const helpTips = useStore((s) => s.helpTips)
  const setHelpTips = useStore((s) => s.setHelpTips)
  const docs = import.meta.env.DEV ? DOCS_LIVE : `${import.meta.env.BASE_URL}docs/`
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/30 backdrop-blur-[2px]" onClick={onClose}>
      <div
        role="dialog"
        aria-label="About Mud Wire"
        className="w-[260px] rounded-2xl border border-line bg-panel px-6 py-7 text-center shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="mx-auto mb-3 h-11 w-11 rounded-xl" />
        <div className="text-[15px] font-semibold tracking-tight">Mud Wire</div>
        <div className="mt-1 text-xs text-muted">Designed by Carl McAteer</div>
        <div className="mt-5 text-[11px] leading-relaxed text-muted">
          Version {APP_VERSION}
          <br />
          Last updated {formatDate(__BUILD_DATE__)}
        </div>
        <div className="mt-5 flex flex-col items-center gap-2 border-t border-line pt-4 text-xs">
          <a href={docs} target="_blank" rel="noreferrer" className="font-medium text-accent hover:underline">
            Read the docs →
          </a>
          <label className="flex cursor-pointer items-center gap-2 text-muted">
            <input type="checkbox" className="h-3.5 w-3.5 accent-[var(--color-accent)]" checked={helpTips} onChange={(e) => setHelpTips(e.target.checked)} />
            Show help cards on hover
          </label>
        </div>
      </div>
    </div>
  )
}
