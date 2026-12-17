import { useCallback, useEffect, useRef, useState } from 'react'
import type { BoardDocument } from '@/domain/board/types'
import { saveBoard } from './api'
import type { EditorStore } from './editor/store'

export type SaveState = 'saved' | 'pending' | 'saving' | 'error'
type Snapshot = { doc: BoardDocument; title: string; legendId: string | null }

const AUTOSAVE_MS = 1500

/**
 * Saves the board 1.5 s after the last change (never in the middle of a drag), when the page is hidden
 * or left, and on unmount. Returns the state for the status indicator and a manual retry.
 */
export function useAutosave(boardId: string, store: EditorStore, title: string, legendId: string | null, fallbackTitle: string) {
  const [state, setState] = useState<SaveState>('saved')
  const [initial] = useState<Snapshot>(() => ({ doc: store.getState().doc, title, legendId }))
  const latest = useRef<Snapshot>(initial)
  const saved = useRef<Snapshot>(initial)
  const timer = useRef<number | null>(null)
  const running = useRef<Promise<void> | null>(null)

  const flush = useCallback(async (): Promise<void> => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
    while (running.current) await running.current
    const snap = latest.current
    const s = saved.current
    if (snap.doc === s.doc && snap.title === s.title && snap.legendId === s.legendId) return
    setState('saving')
    running.current = saveBoard(boardId, { title: snap.title.trim() || fallbackTitle, legendId: snap.legendId, document: snap.doc })
      .then(() => {
        saved.current = snap
        setState(latest.current === snap ? 'saved' : 'pending')
      })
      .catch(() => setState('error'))
      .finally(() => {
        running.current = null
      })
    return running.current
  }, [boardId, fallbackTitle])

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
    if (title === latest.current.title && legendId === latest.current.legendId) return
    latest.current = { ...latest.current, title, legendId }
    schedule()
  }, [title, legendId, schedule])

  useEffect(() => {
    const hide = () => {
      if (document.visibilityState === 'hidden') void flush()
    }
    const beforeUnload = (e: BeforeUnloadEvent) => {
      const s = saved.current
      const l = latest.current
      if (l.doc !== s.doc || l.title !== s.title || l.legendId !== s.legendId) {
        void flush()
        e.preventDefault()
      }
    }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', hide)
    window.addEventListener('beforeunload', beforeUnload)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('beforeunload', beforeUnload)
      void flush()
    }
  }, [flush])

  return { state, retry: flush }
}
