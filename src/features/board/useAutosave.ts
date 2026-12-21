import { useCallback, useEffect, useRef, useState } from 'react'
import type { BoardDocument } from '@/domain/board/types'
import type { EditorStore } from './editor/store'

export type SaveState = 'saved' | 'pending' | 'saving' | 'error' | 'invalid'
type Snapshot<T> = { doc: BoardDocument; data: T }

/**
 * Persists a snapshot and returns the data that is now stored: normally `next.data`; `prev.data`
 * when the form is invalid and only the board could be saved (shown as "Proveri polja").
 */
export type SaveFn<T> = (next: Snapshot<T>, prev: Snapshot<T>) => Promise<T>

const AUTOSAVE_MS = 1500

/**
 * Saves the board document plus related data (title, legend, exercise form…) 1.5 s after the last
 * change (never in the middle of a drag), when the page is hidden or left, when the connection returns, and on unmount.
 * `data` must be a new object only when it changed (React state). Returns the state for the
 * status indicator and a manual retry.
 */
export function useAutosave<T>(store: EditorStore, data: T, save: SaveFn<T>) {
  const [state, setState] = useState<SaveState>('saved')
  const [initial] = useState<Snapshot<T>>(() => ({ doc: store.getState().doc, data }))
  const latest = useRef<Snapshot<T>>(initial)
  const saved = useRef<Snapshot<T>>(initial)
  const saveRef = useRef(save)
  const timer = useRef<number | null>(null)
  const running = useRef<Promise<void> | null>(null)

  useEffect(() => {
    saveRef.current = save
  }, [save])

  const flush = useCallback(async (): Promise<void> => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
    while (running.current) await running.current
    const snap = latest.current
    const prev = saved.current
    if (snap.doc === prev.doc && snap.data === prev.data) return
    setState('saving')
    running.current = saveRef
      .current(snap, prev)
      .then((stored) => {
        saved.current = { doc: snap.doc, data: stored }
        if (stored !== snap.data) setState('invalid')
        else setState(latest.current === snap ? 'saved' : 'pending')
      })
      .catch(() => setState('error'))
      .finally(() => {
        running.current = null
      })
    return running.current
  }, [])

  const schedule = useCallback(() => {
    setState('pending')
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => void flush(), AUTOSAVE_MS)
  }, [flush])

  useEffect(
    () =>
      store.subscribe((s) => {
        if (s.base || s.doc === latest.current.doc) return
        latest.current = { ...latest.current, doc: s.doc }
        schedule()
      }),
    [store, schedule],
  )

  useEffect(() => {
    if (data === latest.current.data) return
    latest.current = { ...latest.current, data }
    schedule()
  }, [data, schedule])

  useEffect(() => {
    const hide = () => {
      if (document.visibilityState === 'hidden') void flush()
    }
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (latest.current.doc !== saved.current.doc || latest.current.data !== saved.current.data) {
        void flush()
        e.preventDefault()
      }
    }
    // a save that failed without internet is sent again as soon as the connection is back
    const online = () => void flush()
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', hide)
    window.addEventListener('beforeunload', beforeUnload)
    window.addEventListener('online', online)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('beforeunload', beforeUnload)
      window.removeEventListener('online', online)
      void flush()
    }
  }, [flush])

  return { state, retry: flush }
}
