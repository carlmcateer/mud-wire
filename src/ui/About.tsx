import { useEffect } from 'react'
import { APP_VERSION } from '../core/gcode'

const formatDate = (iso: string) => {
  const d = new Date(`${iso}T12:00:00`)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })
}

/** Minimal About card: name, designer, version, last updated. */
export function About({ onClose }: { onClose: () => void }) {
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
      </div>
    </div>
  )
}
