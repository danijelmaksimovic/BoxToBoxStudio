import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { t } from '@/i18n'
import { stepTime } from '@/domain/board/animation'
import { IconButton } from '@/ui/IconButton'
import { BoardPreview } from '../editor/BoardCanvas'
import { PlaybackControls } from './AnimationBar'
import type { AnimationEditor } from './useAnimationEditor'

/** Full-screen playback for showing the drill to players (browser full screen where it is allowed). */
export function PresentationView({ anim, onClose }: { anim: AnimationEditor; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const { timeline, animation, time, step, stepCount, runningStep, actions } = anim
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })

  useEffect(() => {
    const el = ref.current
    let entered = false
    if (el?.requestFullscreen && !document.fullscreenElement) {
      el.requestFullscreen()
        .then(() => {
          entered = true
        })
        .catch(() => {
          // not allowed (e.g. iPhone): the overlay alone covers the screen
        })
    }
    // leaving full screen with the browser's own Esc/back closes the presentation
    const onChange = () => {
      if (entered && !document.fullscreenElement) closeRef.current()
    }
    document.addEventListener('fullscreenchange', onChange)
    return () => {
      document.removeEventListener('fullscreenchange', onChange)
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        closeRef.current()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  if (!timeline || !animation) return null
  const frame = timeline.frameAt(time ?? stepTime(animation, step))
  const shown = runningStep ?? step

  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={`${t('board.animation.present')}: ${animation.name}`}
      className="fixed inset-0 z-50 flex flex-col bg-black pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-white"
    >
      <button
        type="button"
        aria-label={anim.playing ? t('board.animation.pause') : t('board.animation.play')}
        onClick={anim.playing ? actions.pause : actions.play}
        className="flex min-h-0 flex-1 items-center justify-center p-2"
      >
        <BoardPreview document={frame} className="max-h-full max-w-full" />
      </button>
      <div className="flex shrink-0 flex-wrap items-center justify-center gap-2 bg-surface px-2 py-1.5 text-text">
        <PlaybackControls anim={anim} />
        <span className="px-2 text-sm text-muted tabular-nums">
          {shown === 0 ? t('board.animation.start') : t('board.animation.stepOf', { n: shown, total: stepCount })}
        </span>
        <IconButton label={t('board.animation.close')} icon={<X className="size-5" />} onClick={onClose} />
      </div>
    </div>
  )
}
