import { useSyncExternalStore } from 'react'

// Colour theme store. Independent of the demo data, the session, logout, role switches and demo
// resets: it lives in its own localStorage key and follows the OS until the user picks a theme.
const KEY = 'fairconnect-theme'
const THEME_COLOR = { light: '#ffffff', dark: '#0a1222' }
const media = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null

let memoryPref = null // fallback when localStorage is unavailable
function readPref() {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : null
  } catch {
    return memoryPref
  }
}
const osTheme = () => (media?.matches ? 'dark' : 'light')

let preference = readPref()
let printing = false
const resolve = () => (printing ? 'light' : preference || osTheme())
let resolved = resolve()

const listeners = new Set()
const emit = () => listeners.forEach((l) => l())

function applyTheme() {
  const next = resolve()
  const root = document.documentElement
  const changed = next !== resolved || root.classList.contains('dark') !== (next === 'dark')
  resolved = next
  if (changed) {
    // Suppress transitions for one frame so colours don't animate mid-switch.
    root.classList.add('fc-theme-switching')
    root.classList.toggle('dark', next === 'dark')
    root.style.colorScheme = next
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[next])
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('fc-theme-switching')))
  }
  emit()
}

export const getPreference = () => preference
export const getResolvedTheme = () => resolved

export function setTheme(theme) {
  if (theme !== 'light' && theme !== 'dark') return
  preference = theme
  try {
    localStorage.setItem(KEY, theme)
  } catch {
    memoryPref = theme
  }
  applyTheme()
}
export const toggleTheme = () => setTheme(resolved === 'dark' ? 'light' : 'dark')

if (typeof window !== 'undefined') {
  // OS changes only matter until the user has made a choice.
  media?.addEventListener?.('change', () => !preference && applyTheme())
  // Another tab picked a theme.
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return
    preference = readPref()
    applyTheme()
  })
  // Print app pages in light mode.
  window.addEventListener('beforeprint', () => ((printing = true), applyTheme()))
  window.addEventListener('afterprint', () => ((printing = false), applyTheme()))
  applyTheme()
}

const subscribe = (l) => (listeners.add(l), () => listeners.delete(l))

/** `{ theme: 'light' | 'dark', preference: 'light' | 'dark' | null, setTheme, toggle }` */
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, getResolvedTheme)
  return { theme, preference, setTheme, toggle: toggleTheme }
}

// ---------- Recharts palettes (SVG attributes need real colour values) ----------
const CHARTS = {
  light: {
    CHART: { brand: '#2563eb', brandLight: '#93b4fb', ai: '#7c3aed', success: '#16a34a', warning: '#d97706', navy: '#0f1f45', grid: '#e5eaf2', ink: '#94a3b8', cursor: '#f4f7fc' },
  },
  dark: {
    CHART: { brand: '#60a5fa', brandLight: '#2b4a80', ai: '#a78bfa', success: '#22c55e', warning: '#f59e0b', navy: '#c6d1e1', grid: '#24344f', ink: '#7d8ca5', cursor: '#16233b' },
  },
}
export function chartTheme(theme) {
  const { CHART } = CHARTS[theme] || CHARTS.light
  return {
    CHART,
    axisProps: { tick: { fill: CHART.ink, fontSize: 12 }, axisLine: false, tickLine: false },
    tooltipProps: {
      cursor: { fill: CHART.cursor },
      contentStyle: {
        borderRadius: 12,
        border: '1px solid var(--color-line)',
        background: 'var(--color-surface-raised)',
        color: 'var(--color-ink-900)',
        fontSize: 13,
        boxShadow: theme === 'dark' ? '0 12px 40px -12px rgb(0 0 0 / 0.6)' : '0 12px 40px -12px rgb(15 31 69 / 0.18)',
      },
      labelStyle: { color: 'var(--color-ink-900)', fontWeight: 600 },
      itemStyle: { color: 'var(--color-ink-700)' },
    },
  }
}
/** Chart colours for the current theme; re-renders charts when the theme changes. */
export function useChartTheme() {
  const { theme } = useTheme()
  return chartTheme(theme)
}
