import type { BoardDocument } from '@/domain/board/types'
import type { ExerciseFields } from '@/domain/exercise/types'
import { normalizeText } from '@/domain/exercise/filters'
import type { ExerciseSnapshot, SessionItem, SessionSummary, SourceState } from './types'

export function createSnapshot(fields: ExerciseFields, legendId: string | null, document: BoardDocument): ExerciseSnapshot {
  return { schemaVersion: 1, fields, legendId, document }
}

/** Sum of item durations; items without a duration count as 0. */
export function totalMinutes(items: Pick<SessionItem, 'durationMin'>[]): number {
  return items.reduce((sum, item) => sum + (item.durationMin ?? 0), 0)
}

/** Whether the library original changed after the copy was taken, was deleted, or never existed. */
export function sourceState(item: Pick<SessionItem, 'sourceExerciseId' | 'sourceUpdatedAt' | 'sourceDeleted' | 'snapshotTakenAt'>): SourceState {
  if (!item.sourceExerciseId) return 'none'
  if (item.sourceDeleted || !item.sourceUpdatedAt) return 'deleted'
  // 1 s tolerance: the copy and the original are often written in the same moment
  return Date.parse(item.sourceUpdatedAt) - Date.parse(item.snapshotTakenAt) > 1000 ? 'changed' : 'current'
}

/** Local date of today as YYYY-MM-DD (the date input format). */
export function todayIso(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** Sessions by date (newest first, undated last), then by last change; filtered by title without diacritics. */
export function filterSessions(list: SessionSummary[], query: string): SessionSummary[] {
  const words = normalizeText(query).split(/\s+/).filter(Boolean)
  return list
    .filter((s) => words.every((w) => normalizeText(s.title).includes(w)))
    .sort((a, b) => {
      if (a.sessionDate !== b.sessionDate) {
        if (!a.sessionDate) return 1
        if (!b.sessionDate) return -1
        return b.sessionDate.localeCompare(a.sessionDate)
      }
      return b.updatedAt.localeCompare(a.updatedAt)
    })
}

