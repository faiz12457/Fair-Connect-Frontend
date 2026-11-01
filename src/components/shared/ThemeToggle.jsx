import { useRef } from 'react'
import { Sun, Moon } from 'lucide-react'
import { useTheme } from '@/lib/theme'
import { cx } from '@/lib/format'

const OPTIONS = [
  { value: 'light', label: 'Light mode', icon: Sun },
  { value: 'dark', label: 'Dark mode', icon: Moon },
]

/** Two-segment light/dark switch. `tone="onDark"` for navy headers. */
export default function ThemeToggle({ className, tone = 'default' }) {
  const { theme, setTheme } = useTheme()
  const refs = useRef([])
  const onDark = tone === 'onDark'

  const onKeyDown = (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
    e.preventDefault()
    const i = OPTIONS.findIndex((o) => o.value === theme)
    const next = (i + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1) + OPTIONS.length) % OPTIONS.length
    setTheme(OPTIONS[next].value)
    refs.current[next]?.focus()
  }

  return (
    <div
      role="radiogroup"
      aria-label="Color theme"
      onKeyDown={onKeyDown}
      className={cx(
        'inline-flex shrink-0 items-center gap-0.5 rounded-full p-0.5 ring-1 ring-inset',
        onDark ? 'bg-white/10 ring-white/15' : 'bg-surface-muted ring-line',
        className,
      )}
    >
      {OPTIONS.map((o, i) => {
        const active = theme === o.value
        const Icon = o.icon
        return (
          <button
            key={o.value}
            ref={(el) => (refs.current[i] = el)}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={o.label}
            title={o.label}
            tabIndex={active ? 0 : -1}
            onClick={() => setTheme(o.value)}
            className={cx(
              'grid size-8 place-items-center rounded-full transition-colors',
              active
                ? onDark
                  ? 'bg-white/20 text-white'
                  : 'bg-surface-raised text-ink-900 shadow-sm ring-1 ring-line ring-inset'
                : onDark
                  ? 'text-white/60 hover:text-white'
                  : 'text-ink-400 hover:text-ink-700',
            )}
          >
            <Icon className="size-4" strokeWidth={2} aria-hidden="true" />
          </button>
        )
      })}
    </div>
  )
}
