import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { readThemePreference, resolveDark, THEME_STORAGE_KEY, type ThemePreference } from './theme'
import { ThemeContext } from './ThemeContext'

const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)')

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>(readThemePreference)
  const [systemDark, setSystemDark] = useState(() => darkQuery().matches)

  useEffect(() => {
    const query = darkQuery()
    const onChange = (event: MediaQueryListEvent) => setSystemDark(event.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  const isDark = resolveDark(preference, systemDark)

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark)
  }, [isDark])

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next)
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next)
    } catch {
      // storage unavailable (private mode) – theme still applies for this visit
    }
  }, [])

  const value = useMemo(() => ({ preference, isDark, setPreference }), [preference, isDark, setPreference])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
