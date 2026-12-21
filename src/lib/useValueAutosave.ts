import { useCallback, useEffect, useRef, useState } from 'react'
import type { SaveState } from '@/features/board/useAutosave'

const AUTOSAVE_MS = 1000

/**
 * Saves a form value 1 s after the last change, when the page is hidden, when the connection returns and on unmount; an invalid
 * value is not saved (state "invalid"). `value` must be a new object only when it changed (React state).
 */
export function useValueAutosave<T>(value: T, save: (value: T) => Promise<void>, isValid: (value: T) => boolean) {
  const [state, setState] = useState<SaveState>('saved')
  const [initial] = useState(value)
  const latest = useRef(initial)
  const saved = useRef(initial)
  const saveRef = useRef(save)
  const validRef = useRef(isValid)
  const timer = useRef<number | null>(null)
  const running = useRef<Promise<void> | null>(null)

  useEffect(() => {
    saveRef.current = save
    validRef.current = isValid
  }, [save, isValid])

  const flush = useCallback(async (): Promise<void> => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
    while (running.current) await running.current
    const next = latest.current
    if (next === saved.current) return
    if (!validRef.current(next)) {
      setState('invalid')
      return
    }
    setState('saving')
    running.current = saveRef
      .current(next)
      .then(() => {
        saved.current = next
        setState(latest.current === next ? 'saved' : 'pending')
      })
      .catch(() => setState('error'))
      .finally(() => {
        running.current = null
      })
    return running.current
  }, [])

  useEffect(() => {
    if (value === latest.current) return
    latest.current = value
    setState('pending')
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => void flush(), AUTOSAVE_MS)
  }, [value, flush])

  useEffect(() => {
    const hide = () => document.visibilityState === 'hidden' && void flush()
    // a save that failed without internet is sent again as soon as the connection is back
    const online = () => void flush()
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', hide)
    window.addEventListener('online', online)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('online', online)
      void flush()
    }
  }, [flush])

  return { state, retry: flush }
}
