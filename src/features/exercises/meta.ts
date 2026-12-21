import { t } from '@/i18n'
import type { ExerciseSummary } from '@/domain/exercise/types'

/** Short labels for duration and player count (cards, dashboard). */
export function exerciseMeta(e: Pick<ExerciseSummary, 'durationMin' | 'playersMin' | 'playersMax'>) {
  const players =
    e.playersMin !== null && e.playersMax !== null && e.playersMin !== e.playersMax
      ? t('exercises.playersRange', { min: e.playersMin, max: e.playersMax })
      : (e.playersMin ?? e.playersMax) !== null
        ? t('exercises.players', { count: (e.playersMin ?? e.playersMax)! })
        : null
  const duration = e.durationMin !== null ? t('count.minutes', { count: e.durationMin }) : null
  return { players, duration }
}
