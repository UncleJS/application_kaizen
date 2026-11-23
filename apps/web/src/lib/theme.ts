import { useCallback, useEffect, useState } from 'react'

/**
 * Theme: dark by default, light on request. The choice is kept in
 * localStorage under THEME_STORAGE_KEY and applied as <html data-theme>.
 * index.html runs the same logic inline before first paint, so the page
 * never flashes the wrong theme.
 */
export type Theme = 'dark' | 'light'

export const THEME_STORAGE_KEY = 'kaizen-theme'

const listeners = new Set<(t: Theme) => void>()

export function readStoredTheme(): Theme {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

export function currentTheme(): Theme {
  if (typeof document === 'undefined') return 'dark'
  return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark'
}

export function applyTheme(theme: Theme): void {
  document.documentElement.setAttribute('data-theme', theme)
  document.documentElement.style.colorScheme = theme
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme)
  } catch {
    // Private mode or blocked storage: the theme still applies for this page.
  }
  for (const fn of listeners) fn(theme)
}

export function useTheme(): { theme: Theme; setTheme: (t: Theme) => void; toggle: () => void } {
  const [theme, setThemeState] = useState<Theme>(currentTheme)

  useEffect(() => {
    const fn = (t: Theme) => setThemeState(t)
    listeners.add(fn)
    // Another tab changed the theme.
    const onStorage = (e: StorageEvent) => {
      if (e.key === THEME_STORAGE_KEY) applyTheme(e.newValue === 'light' ? 'light' : 'dark')
    }
    window.addEventListener('storage', onStorage)
    return () => {
      listeners.delete(fn)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const setTheme = useCallback((t: Theme) => applyTheme(t), [])
  const toggle = useCallback(() => applyTheme(currentTheme() === 'dark' ? 'light' : 'dark'), [])
  return { theme, setTheme, toggle }
}
