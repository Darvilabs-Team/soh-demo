import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

// ---------------- Appearance (light / dark) ----------------
// `Theme` is what the user picked; `resolved` is what is actually painted.
// "system" follows the OS setting and keeps following it while it changes.
export type Theme = 'light' | 'dark' | 'system'
export type Resolved = 'light' | 'dark'

export const THEME_KEY = 'soh.theme'
const THEMES: Theme[] = ['light', 'dark', 'system']

const mql = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null)
const systemTheme = (): Resolved => (mql()?.matches ? 'dark' : 'light')

export function readTheme(): Theme {
  try {
    const v = localStorage.getItem(THEME_KEY)
    if (v && (THEMES as string[]).includes(v)) return v as Theme
  } catch { /* ignore */ }
  return 'system'
}

/** Paint the resolved theme on <html>. Kept in sync with the pre-paint script in index.html. */
export function applyTheme(resolved: Resolved) {
  const el = document.documentElement
  if (el.dataset.theme && el.dataset.theme !== resolved) {
    // Suppress per-element colour transitions so the whole UI flips in one frame
    // instead of every card easing through an in-between shade.
    el.classList.add('theme-switching')
    window.setTimeout(() => el.classList.remove('theme-switching'), 120)
  }
  el.dataset.theme = resolved
  el.style.colorScheme = resolved
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'dark' ? '#0a1216' : '#f6f7f6')
}

type Ctx = { theme: Theme; resolved: Resolved; setTheme: (t: Theme) => void; toggle: () => void }
const ThemeCtx = createContext<Ctx | null>(null)

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(readTheme)
  const [system, setSystem] = useState<Resolved>(systemTheme)

  // Follow the OS while "system" is selected.
  useEffect(() => {
    const m = mql()
    if (!m) return
    const onChange = (e: MediaQueryListEvent) => setSystem(e.matches ? 'dark' : 'light')
    m.addEventListener('change', onChange)
    return () => m.removeEventListener('change', onChange)
  }, [])

  const resolved: Resolved = theme === 'system' ? system : theme

  useEffect(() => { applyTheme(resolved) }, [resolved])

  const setTheme = useCallback((t: Theme) => {
    setThemeState(t)
    try { localStorage.setItem(THEME_KEY, t) } catch { /* ignore */ }
  }, [])

  // Mirror the choice across tabs so a rebrand/appearance change holds everywhere.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => { if (e.key === THEME_KEY) setThemeState(readTheme()) }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const value = useMemo<Ctx>(() => ({
    theme,
    resolved,
    setTheme,
    toggle: () => setTheme(resolved === 'dark' ? 'light' : 'dark'),
  }), [theme, resolved, setTheme])

  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>
}

export function useTheme(): Ctx {
  return useContext(ThemeCtx) ?? { theme: 'light', resolved: 'light', setTheme: () => {}, toggle: () => {} }
}

/** True when the dark palette is painted — for canvas/3D/chart code that cannot use CSS tokens. */
export const useIsDark = () => useTheme().resolved === 'dark'
