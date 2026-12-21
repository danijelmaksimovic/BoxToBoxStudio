import { t } from '@/i18n'
import type { BoardDocument } from '@/domain/board/types'
import type { ExerciseFields } from '@/domain/exercise/types'

export type ExerciseExport = { fields: ExerciseFields; categoryName: string | null; document: BoardDocument }

/** Meta line of an exercise: category · age · players · duration · area. */
export function exerciseFacts(e: Pick<ExerciseExport, 'fields' | 'categoryName'>): string[] {
  const f = e.fields
  const facts: string[] = []
  if (e.categoryName) facts.push(e.categoryName)
  if (f.ageGroup) facts.push(f.ageGroup)
  if (f.playersMin || f.playersMax)
    facts.push(`${t('exercises.fields.players')}: ${f.playersMin && f.playersMax && f.playersMin !== f.playersMax ? `${f.playersMin}–${f.playersMax}` : (f.playersMin ?? f.playersMax)}`)
  if (f.durationMin) facts.push(t('count.minutes', { count: f.durationMin }))
  if (f.areaLengthM && f.areaWidthM) facts.push(`${f.areaLengthM} × ${f.areaWidthM} m`)
  return facts
}

