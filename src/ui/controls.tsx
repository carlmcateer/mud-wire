import { useEffect, useId, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { useStore } from '../state/store'

/** True in Advanced mode. */
export function useAdvanced(): boolean {
  return useStore((s) => s.uiMode === 'advanced')
}

/** Small tag on an expert control that shows in Simple mode only because it is set (not at its default). */
export function AdvancedTag() {
  return (
    <span
      title="An Advanced setting, shown because it is changed from the default"
      className="inline-flex items-center rounded-full border border-line px-1.5 py-px text-[9px] font-medium uppercase tracking-wide text-muted"
    >
      Advanced
    </span>
  )
}

/**
 * An expert control: shown in Advanced mode, and in Simple mode only while it is in use (changed from its
 * default, so nothing shapes the print out of sight), then with an Advanced tag.
 */
export function Adv({ inUse = false, children }: { inUse?: boolean; children: ReactNode }) {
  const advanced = useAdvanced()
  if (advanced) return <>{children}</>
  if (!inUse) return null
  return (
    <div className="space-y-1">
      <AdvancedTag />
      {children}
    </div>
  )
}

export function ComingSoon({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border border-line bg-panel-2 px-1.5 py-px text-[10px] font-medium uppercase tracking-wide text-muted ${className}`}
    >
      Soon
    </span>
  )
}

export function Section({
  title,
  icon,
  defaultOpen = true,
  disabled,
  note,
  advanced,
  children,
}: {
  title: string
  icon?: ReactNode
  defaultOpen?: boolean
  /** An expert section: hidden in Simple mode unless `{ inUse: true }`. */
  advanced?: boolean | { inUse: boolean }
  /** Grey out and block the section's controls. */
  disabled?: boolean
  note?: ReactNode
  children: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  const isAdvanced = useAdvanced()
  const inUse = typeof advanced === 'object' && advanced.inUse
  if (advanced && !isAdvanced && !inUse) return null
  return (
    <section className="border-b border-line">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-2 px-4 py-3 text-left text-[13px] font-semibold tracking-tight hover:bg-panel-2/60"
      >
        <span className="text-muted">{icon}</span>
        <span className={`flex-1 ${disabled ? 'text-muted' : ''}`}>{title}</span>
        {advanced && !isAdvanced && <AdvancedTag />}
        <ChevronDown size={15} className={`text-muted transition-transform ${open ? '' : '-rotate-90'}`} />
      </button>
      {open && (
        <div className="px-4 pb-4">
          {note && <p className="mb-3 rounded-lg border border-line bg-panel-2 p-2.5 text-[11px] leading-snug text-muted">{note}</p>}
          <div inert={disabled} aria-disabled={disabled} className={`space-y-3.5 ${disabled ? 'pointer-events-none select-none opacity-40 grayscale' : ''}`}>
            {children}
          </div>
        </div>
      )}
    </section>
  )
}

export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  unit,
  hint,
  slider = true,
  disabled,
}: {
  label: string
  value: number
  onChange: (v: number) => void
  min: number
  max: number
  step?: number
  unit?: string
  hint?: ReactNode
  slider?: boolean
  disabled?: boolean
}) {
  const id = useId()
  const [text, setText] = useState(String(value))
  useEffect(() => {
    if (Number(text) !== value) setText(String(value))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  const commit = (s: string) => {
    setText(s)
    const v = Number(s)
    if (s.trim() !== '' && Number.isFinite(v)) onChange(v)
  }
  return (
    <div className={disabled ? 'pointer-events-none opacity-50' : ''}>
      <div className="mb-1 flex items-baseline gap-2">
        <label htmlFor={id} className="flex-1 text-xs text-muted">
          {label}
        </label>
        <div className="flex items-center rounded-md border border-line bg-panel-2 focus-within:border-accent">
          <input
            id={id}
            type="number"
            value={text}
            min={min}
            max={max}
            step={step}
            onChange={(e) => commit(e.target.value)}
            onBlur={() => setText(String(value))}
            className="w-[4.5rem] bg-transparent px-2 py-1 text-right text-xs tabular-nums outline-none"
          />
          {unit && <span className="pr-2 text-[11px] text-muted">{unit}</span>}
        </div>
      </div>
      {slider && (
        <input
          type="range"
          aria-label={label}
          min={min}
          max={max}
          step={step}
          value={Math.min(Math.max(value, min), max)}
          onChange={(e) => commit(e.target.value)}
          className="h-1.5 w-full cursor-pointer"
        />
      )}
      {hint && <p className="mt-1 text-[11px] leading-snug text-muted">{hint}</p>}
    </div>
  )
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  size = 'md',
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: ReactNode; disabled?: boolean; title?: string }[]
  size?: 'sm' | 'md'
}) {
  return (
    <div className="inline-flex rounded-lg border border-line bg-panel-2 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          title={o.title}
          disabled={o.disabled}
          onClick={() => onChange(o.value)}
          className={`flex items-center gap-1.5 rounded-md font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
            size === 'sm' ? 'px-2 py-1 text-xs' : 'px-3 py-1.5 text-[13px]'
          } ${value === o.value ? 'bg-panel text-fg shadow-sm ring-1 ring-line' : 'text-muted hover:text-fg'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Button({
  children,
  onClick,
  variant = 'default',
  title,
  disabled,
  className = '',
}: {
  children: ReactNode
  onClick?: () => void
  variant?: 'default' | 'primary' | 'ghost'
  title?: string
  disabled?: boolean
  className?: string
}) {
  const styles = {
    default: 'border border-line bg-panel hover:bg-panel-2',
    primary: 'bg-accent text-accent-fg hover:brightness-110 shadow-sm',
    ghost: 'hover:bg-panel-2 text-muted hover:text-fg',
  }[variant]
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition disabled:opacity-40 ${styles} ${className}`}
    >
      {children}
    </button>
  )
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-xs text-muted">{label}</span>
      {children}
    </div>
  )
}

export function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 text-xs text-muted">
      {label}
      <input type="checkbox" className="h-3.5 w-3.5 accent-[var(--color-accent)]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  )
}
