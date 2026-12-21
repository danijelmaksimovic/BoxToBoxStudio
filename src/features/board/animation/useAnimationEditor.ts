import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from 'zustand'
import { t } from '@/i18n'
import {
  MAX_ANIMATIONS,
  MAX_STEPS,
  addAnimation,
  createTimeline,
  duplicateStep,
  insertStep,
  moveStep,
  removeAnimation,
  removeStep,
  renameAnimation,
  setBallCarrier,
  setStepDuration,
  setStepPoses,
  stepAt,
  stepTime,
} from '@/domain/board/animation'
import type { BoardDocument } from '@/domain/board/types'
import { showToast } from '@/ui/toast'
import { createEditorStore, type EditorStore } from '../editor/store'

const lockAll = (doc: BoardDocument): BoardDocument => ({ ...doc, elements: doc.elements.map((el) => (el.locked ? el : { ...el, locked: true })) })

/**
 * Animation mode of the board editor. The board itself (main store) stays the only source of truth; a second
 * editor store shows the board at the selected step, so the normal drag/rotate interaction can be reused.
 * Every finished change there is turned into the step's poses and committed to the main store (undoable).
 */
export function useAnimationEditor(store: EditorStore, active: boolean) {
  const [stepStore] = useState(() => {
    const s = createEditorStore(store.getState().doc)
    // simple mode = no resize handle (size is not animated)
    s.setState({ mode: 'simple' })
    return s
  })
  const doc = useStore(store, (s) => s.doc)
  const [animationId, setAnimationId] = useState<string | null>(null)
  const animation = doc.animations.find((a) => a.id === animationId) ?? doc.animations[0] ?? null
  const stepCount = animation?.steps.length ?? 0
  const [selectedStep, setSelectedStep] = useState(1)
  const step = Math.min(selectedStep, stepCount)
  /** null = standing at `step`; a number = playing or paused at this time (ms) */
  const [time, setTime] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const timeline = useMemo(() => (animation ? createTimeline(doc, animation) : null), [doc, animation])

  // the board shown in animation mode
  const syncing = useRef(false)
  useEffect(() => {
    if (!active) return
    const view = !timeline ? lockAll(doc) : time !== null ? timeline.frameAt(time) : timeline.stepDocument(step)
    syncing.current = true
    stepStore.setState({ doc: view, base: null })
    syncing.current = false
  }, [active, doc, timeline, time, step, stepStore])

  // entering: same zoom as the drawing view, nothing selected
  useEffect(() => {
    if (!active) return
    const s = store.getState()
    s.setTool('select')
    s.select([])
    stepStore.setState({ view: s.view, selection: [], draft: null })
    return () => {
      setPlaying(false)
      setTime(null)
      store.setState({ view: stepStore.getState().view })
    }
  }, [active, store, stepStore])

  // changes made on the step board → poses of the step
  const latest = useRef({ animation, timeline, step, time })
  useEffect(() => {
    latest.current = { animation, timeline, step, time }
  })
  useEffect(() => {
    if (!active) return
    return stepStore.subscribe((s, prev) => {
      if (syncing.current || s.base !== null) return
      if (s.doc === prev.doc && prev.base === null) return
      const { animation: a, timeline: tl, step: k, time: tm } = latest.current
      if (!a || !tl || k < 1 || tm !== null) return
      const main = store.getState()
      const next = setStepPoses(main.doc, a.id, k, s.doc, tl.states)
      if (next !== main.doc) main.commit(next)
      else {
        // nothing that can be animated changed (e.g. a locked element): show the step as it is
        syncing.current = true
        stepStore.setState({ doc: tl.stepDocument(k) })
        syncing.current = false
      }
    })
  }, [active, store, stepStore])

  // playback
  const timeRef = useRef<number | null>(null)
  useEffect(() => {
    timeRef.current = time
  }, [time])
  useEffect(() => {
    if (!playing || !timeline) return
    let last = performance.now()
    let frame = 0
    const tick = (now: number) => {
      const next = (timeRef.current ?? 0) + (now - last) * speed
      last = now
      if (next >= timeline.duration) {
        setPlaying(false)
        setTime(null)
        setSelectedStep(stepCount)
        return
      }
      timeRef.current = next
      setTime(next)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing, timeline, speed, stepCount])

  const commit = useCallback((next: BoardDocument) => store.getState().commit(next), [store])

  const goTo = useCallback((k: number) => {
    setPlaying(false)
    setTime(null)
    setSelectedStep(k)
    stepStore.getState().select([])
  }, [stepStore])

  /** The transition that is running (or paused): into step s. */
  const runningStep = time !== null && animation ? stepAt(animation, time).step : null

  const actions = {
    play: () => {
      if (!animation || stepCount === 0) return
      const start = time ?? (step >= stepCount ? 0 : stepTime(animation, step))
      stepStore.getState().select([])
      setTime(start)
      setPlaying(true)
    },
    pause: () => setPlaying(false),
    restart: () => {
      if (!animation || stepCount === 0) return
      stepStore.getState().select([])
      setSelectedStep(0)
      setTime(0)
      setPlaying(true)
    },
    previous: () => goTo(Math.max(0, (runningStep ?? step) - 1)),
    next: () => goTo(Math.min(stepCount, runningStep ?? step + 1)),
    goTo,
    setSpeed,
    selectAnimation: (id: string) => {
      setAnimationId(id)
      goTo(1)
    },
    createAnimation: () => {
      const current = store.getState().doc
      if (current.animations.length >= MAX_ANIMATIONS) return showToast(t('board.animation.limit'), 'error')
      const { doc: next, id } = addAnimation(current, t('board.animation.defaultName', { n: current.animations.length + 1 }))
      commit(next)
      setAnimationId(id)
      goTo(1)
    },
    renameAnimation: (name: string) => animation && commit(renameAnimation(store.getState().doc, animation.id, name.trim() || animation.name)),
    removeAnimation: () => {
      if (!animation) return
      commit(removeAnimation(store.getState().doc, animation.id))
      setAnimationId(null)
      goTo(1)
    },
    addStep: () => {
      if (!animation) return
      if (stepCount >= MAX_STEPS) return showToast(t('board.animation.stepLimit'), 'error')
      const at = Math.max(step, runningStep ?? 0)
      commit(insertStep(store.getState().doc, animation.id, at))
      goTo(at + 1)
    },
    duplicateStep: () => {
      if (!animation || step < 1) return
      if (stepCount >= MAX_STEPS) return showToast(t('board.animation.stepLimit'), 'error')
      commit(duplicateStep(store.getState().doc, animation.id, step))
      goTo(step + 1)
    },
    moveStep: (dir: -1 | 1) => {
      if (!animation || step < 1 || step + dir < 1 || step + dir > stepCount) return
      commit(moveStep(store.getState().doc, animation.id, step, dir))
      goTo(step + dir)
    },
    removeStep: () => {
      if (!animation || step < 1) return
      commit(removeStep(store.getState().doc, animation.id, step))
      goTo(Math.max(stepCount > 1 ? 1 : 0, step - 1))
    },
    setDuration: (ms: number) => animation && step >= 1 && commit(setStepDuration(store.getState().doc, animation.id, step, ms)),
    setCarrier: (ballId: string, playerId: string | null) => {
      if (!animation || !timeline || step < 1 || time !== null) return
      commit(setBallCarrier(store.getState().doc, animation.id, step, ballId, playerId, timeline.states))
    },
  }

  return { stepStore, doc, animation, timeline, step, stepCount, time, playing, speed, runningStep, actions }
}

export type AnimationEditor = ReturnType<typeof useAnimationEditor>
