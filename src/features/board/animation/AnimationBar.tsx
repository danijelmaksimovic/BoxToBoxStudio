import { useEffect, useMemo, useState } from 'react'
import { useStore } from 'zustand'
import { ChevronLeft, ChevronRight, Copy, Expand, Pause, Pencil, Play, Plus, RotateCcw, SkipBack, SkipForward, Trash2 } from 'lucide-react'
import { t } from '@/i18n'
import { cn } from '@/lib/cn'
import { SPEEDS, STEP_DURATIONS } from '@/domain/board/animation'
import type { SymbolElement } from '@/domain/board/types'
import type { LegendDetail } from '@/domain/legend/types'
import { Button } from '@/ui/Button'
import { ConfirmDialog } from '@/ui/ConfirmDialog'
import { Dialog } from '@/ui/Dialog'
import { IconButton } from '@/ui/IconButton'
import { Menu } from '@/ui/Menu'
import { selectionActions } from '../editor/actions'
import { pitchFrame } from '@/domain/board/geometry'
import { PresentationView } from './PresentationView'
import type { AnimationEditor } from './useAnimationEditor'

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable)

const seconds = (ms: number) => t('board.animation.seconds', { value: String(ms / 1000).replace('.', ',') })

/** Keyboard in animation mode: Space play/pause, arrows move the selection (or change the step), Esc deselects. */
function useAnimationKeys(anim: AnimationEditor) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (isTyping(e.target) || document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey) return
      const s = anim.stepStore.getState()
      const key = e.key.toLowerCase()
      if (key === ' ') anim.actions[anim.playing ? 'pause' : 'play']()
      else if (key === 'escape') s.select([])
      else if (key.startsWith('arrow') && s.selection.length) {
        const step = e.shiftKey ? 2 : 0.5
        const d = { arrowleft: [-step, 0], arrowright: [step, 0], arrowup: [0, -step], arrowdown: [0, step] }[key]
        if (!d) return
        const frame = pitchFrame(s.doc.pitch)
        const o = frame.toPitch({ x: 0, y: 0 })
        const p = frame.toPitch({ x: d[0]!, y: d[1]! })
        selectionActions(anim.stepStore).nudge(p.x - o.x, p.y - o.y)
      } else if (key === 'arrowleft') anim.actions.previous()
      else if (key === 'arrowright') anim.actions.next()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [anim])
}

/** Play/pause, previous/next, restart and speed – shared by the editor bar and the presentation view. */
/** compact: no previous/next on phones (the step buttons do that in the editor bar) */
export function PlaybackControls({ anim, className, compact }: { anim: AnimationEditor; className?: string; compact?: boolean }) {
  const { actions, playing, stepCount } = anim
  const empty = stepCount === 0
  return (
    <div className={cn('flex items-center gap-0.5', className)}>
      <IconButton label={t('board.animation.restart')} icon={<RotateCcw className="size-5" />} disabled={empty} onClick={actions.restart} />
      <IconButton label={t('board.animation.previous')} icon={<SkipBack className="size-5" />} disabled={empty} onClick={actions.previous} className={cn(compact && 'max-sm:hidden')} />
      <IconButton
        label={playing ? t('board.animation.pause') : t('board.animation.play')}
        icon={playing ? <Pause className="size-5" /> : <Play className="size-5" />}
        disabled={empty}
        onClick={playing ? actions.pause : actions.play}
        className="bg-accent text-accent-fg hover:bg-accent/90"
      />
      <IconButton label={t('board.animation.next')} icon={<SkipForward className="size-5" />} disabled={empty} onClick={actions.next} className={cn(compact && 'max-sm:hidden')} />
      <label className="ml-1 flex items-center">
        <span className="sr-only">{t('board.animation.speed')}</span>
        <select
          value={anim.speed}
          onChange={(e) => actions.setSpeed(Number(e.target.value))}
          className="h-10 rounded-lg border border-border bg-surface px-2 text-sm"
          title={t('board.animation.speed')}
        >
          {SPEEDS.map((s) => (
            <option key={s} value={s}>
              {String(s).replace('.', ',')}×
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}

/** Bottom bar of animation mode: animations, steps, playback. */
export function AnimationBar({ anim }: { anim: AnimationEditor }) {
  const { animation, actions, step, stepCount, runningStep, time } = anim
  const [renaming, setRenaming] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [presenting, setPresenting] = useState(false)
  const animations = anim.doc.animations
  useAnimationKeys(anim)

  if (!animation)
    return (
      <div className="flex flex-wrap items-center justify-center gap-3 px-3 py-3">
        <p className="text-sm text-muted">{t('board.animation.none')}</p>
        <Button onClick={actions.createAnimation}>
          <Plus className="size-4" aria-hidden="true" />
          {t('board.animation.create')}
        </Button>
      </div>
    )

  const activeStep = runningStep ?? step
  const current = animation.steps[step - 1]
  return (
    <div className="flex w-full flex-col gap-1 px-1.5 py-1.5 lg:max-w-4xl">
      <div className="flex items-center gap-1">
        {animations.length > 1 ? (
          <select
            aria-label={t('board.animation.choose')}
            value={animation.id}
            onChange={(e) => actions.selectAnimation(e.target.value)}
            className="h-10 max-w-36 shrink-0 truncate rounded-lg border border-border bg-surface px-2 text-sm font-medium"
          >
            {animations.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        ) : (
          <span className="max-w-28 shrink-0 truncate px-1 text-sm font-medium">{animation.name}</span>
        )}
        <Menu
          label={t('board.animation.menu')}
          items={[
            { label: t('board.animation.create'), icon: <Plus className="size-4" />, onSelect: actions.createAnimation },
            { label: t('board.animation.rename'), icon: <Pencil className="size-4" />, onSelect: () => setRenaming(true) },
            { label: t('board.animation.remove'), icon: <Trash2 className="size-4" />, danger: true, onSelect: () => setRemoving(true) },
          ]}
        />
        <div role="tablist" aria-label={t('board.animation.steps')} className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-0.5">
          {Array.from({ length: stepCount + 1 }, (_, k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={activeStep === k}
              onClick={() => actions.goTo(k)}
              className={cn(
                'h-10 min-w-10 shrink-0 rounded-lg border px-2.5 text-sm tabular-nums',
                activeStep === k ? 'border-accent bg-accent-soft font-semibold text-accent' : 'border-border hover:bg-surface-2',
              )}
            >
              {k === 0 ? t('board.animation.start') : k}
            </button>
          ))}
          <IconButton label={t('board.animation.addStep')} icon={<Plus className="size-5" />} onClick={actions.addStep} className="size-10 shrink-0 border border-dashed border-border" />
        </div>
      </div>
      <div className="flex items-center gap-1">
        <PlaybackControls anim={anim} compact />
        <div className="ml-auto flex items-center gap-0.5">
          {current && time === null && (
            <>
              <label className="flex items-center">
                <span className="sr-only">{t('board.animation.duration')}</span>
                <select
                  value={current.durationMs}
                  onChange={(e) => actions.setDuration(Number(e.target.value))}
                  title={t('board.animation.duration')}
                  className="h-10 rounded-lg border border-border bg-surface px-2 text-sm"
                >
                  {[...new Set([...STEP_DURATIONS, current.durationMs])].sort((a, b) => a - b).map((ms) => (
                    <option key={ms} value={ms}>
                      {seconds(ms)}
                    </option>
                  ))}
                </select>
              </label>
              <Menu
                label={t('board.animation.stepMenu')}
                items={[
                  { label: t('board.animation.duplicateStep'), icon: <Copy className="size-4" />, onSelect: actions.duplicateStep },
                  ...(step > 1 ? [{ label: t('board.animation.moveEarlier'), icon: <ChevronLeft className="size-4" />, onSelect: () => actions.moveStep(-1) }] : []),
                  ...(step < stepCount ? [{ label: t('board.animation.moveLater'), icon: <ChevronRight className="size-4" />, onSelect: () => actions.moveStep(1) }] : []),
                  { label: t('board.animation.removeStep'), icon: <Trash2 className="size-4" />, danger: true, onSelect: actions.removeStep },
                ]}
              />
            </>
          )}
          <IconButton label={t('board.animation.present')} icon={<Expand className="size-5" />} disabled={stepCount === 0} onClick={() => setPresenting(true)} />
        </div>
      </div>

      <RenameDialog key={String(renaming)} open={renaming} name={animation.name} onClose={() => setRenaming(false)} onSave={actions.renameAnimation} />
      <ConfirmDialog
        open={removing}
        title={t('board.animation.remove')}
        confirmLabel={t('common.delete')}
        danger
        onClose={() => setRemoving(false)}
        onConfirm={() => {
          actions.removeAnimation()
          setRemoving(false)
        }}
      >
        {t('board.animation.removeText', { name: animation.name })}
      </ConfirmDialog>
      {presenting && <PresentationView anim={anim} onClose={() => setPresenting(false)} />}
    </div>
  )
}

function RenameDialog({ open, name, onClose, onSave }: { open: boolean; name: string; onClose: () => void; onSave: (name: string) => void }) {
  const [value, setValue] = useState(name)
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t('board.animation.rename')}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            onClick={() => {
              onSave(value)
              onClose()
            }}
          >
            {t('common.save')}
          </Button>
        </>
      }
    >
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">{t('board.animation.name')}</span>
        <input value={value} maxLength={60} onChange={(e) => setValue(e.target.value)} className="h-11 rounded-lg border border-border bg-surface px-3" />
      </label>
    </Dialog>
  )
}

/** Status line over the board in animation mode. */
export function AnimationHint({ anim }: { anim: AnimationEditor }) {
  if (!anim.animation || anim.playing) return null
  const text = anim.time !== null ? t('board.animation.hintPaused') : anim.step === 0 ? t('board.animation.hintStart') : t('board.animation.hintStep', { n: anim.step })
  return (
    <div role="status" className="max-w-full rounded-full bg-nav/90 px-4 py-1.5 text-center text-sm text-nav-fg shadow-lg">
      {text}
    </div>
  )
}

function isBall(el: SymbolElement, categoryOf: Map<string, string | null>) {
  return categoryOf.get(el.symbolRef.symbolId) === 'ball' || /lopt|ball/i.test(el.appearance.name)
}

const symbolName = (el: SymbolElement, index: number) => {
  const mark = el.label ?? (el.number ?? el.appearance.number ?? el.appearance.label)
  return mark !== null && mark !== undefined && mark !== '' ? `${el.appearance.name} ${mark}` : `${el.appearance.name} (${index})`
}

/** Ball possession in a step: for a selected ball choose its player, for a selected player hand over the ball. */
export function BallControl({ anim, legend }: { anim: AnimationEditor; legend: LegendDetail | null }) {
  const selection = useStore(anim.stepStore, (s) => s.selection)
  const categoryOf = useMemo(() => {
    const keys = new Map((legend?.categories ?? []).map((c) => [c.id, c.systemKey as string | null]))
    return new Map((legend?.symbols ?? []).map((s) => [s.id, keys.get(s.categoryId) ?? null]))
  }, [legend])
  const { timeline, step, time, doc, actions } = anim
  if (!timeline || step < 1 || time !== null || selection.length !== 1) return null
  const symbols = doc.elements.filter((el): el is SymbolElement => el.kind === 'symbol')
  const selected = symbols.find((el) => el.id === selection[0])
  if (!selected) return null
  const balls = symbols.filter((el) => isBall(el, categoryOf))
  const players = symbols.filter((el) => !isBall(el, categoryOf))
  const state = timeline.states[step]!

  if (isBall(selected, categoryOf)) {
    const carrier = state.carriers.get(selected.id) ?? ''
    return (
      <label className="flex h-11 items-center gap-2 rounded-xl border border-border bg-surface px-2 text-sm shadow-md">
        <span className="font-medium">{t('board.animation.ballWith')}</span>
        <select value={carrier} onChange={(e) => actions.setCarrier(selected.id, e.target.value || null)} className="h-9 max-w-48 rounded-lg border border-border bg-surface px-2">
          <option value="">{t('board.animation.ballFree')}</option>
          {players.map((p, i) => (
            <option key={p.id} value={p.id}>
              {symbolName(p, i + 1)}
            </option>
          ))}
        </select>
      </label>
    )
  }
  if (balls.length === 0) return null
  const at = state.poses.get(selected.id)!
  const nearest = balls
    .map((b) => ({ b, d: Math.hypot(state.poses.get(b.id)!.x - at.x, state.poses.get(b.id)!.y - at.y) }))
    .sort((a, b) => a.d - b.d)[0]!.b
  if (state.carriers.get(nearest.id) === selected.id) return null
  return (
    <button type="button" onClick={() => actions.setCarrier(nearest.id, selected.id)} className="h-11 rounded-xl border border-border bg-surface px-3 text-sm font-medium text-accent shadow-md">
      {t('board.animation.giveBall')}
    </button>
  )
}
