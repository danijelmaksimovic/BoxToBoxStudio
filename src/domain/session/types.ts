import type { BoardDocument } from '@/domain/board/types'
import type { ExerciseFields } from '@/domain/exercise/types'

/** Copy of an exercise stored in a session item; edits change only this copy. */
export type ExerciseSnapshot = {
  schemaVersion: 1
  fields: ExerciseFields
  legendId: string | null
  document: BoardDocument
}

export type SessionFields = {
  title: string
  sessionDate: string | null // YYYY-MM-DD
  ageGroup: string
  playerCount: number | null
  objective: string
  notes: string
}

/** State of the library original of a session item. */
export type SourceState = 'none' | 'current' | 'changed' | 'deleted'

export type SessionItem = {
  id: string
  position: number
  sourceExerciseId: string | null
  /** greatest of exercise and board update time; null when there is no visible original */
  sourceUpdatedAt: string | null
  sourceDeleted: boolean
  snapshot: ExerciseSnapshot
  durationMin: number | null
  sessionNotes: string
  snapshotTakenAt: string
}

export type SessionSummary = {
  id: string
  title: string
  sessionDate: string | null
  itemCount: number
  totalMinutes: number
  updatedAt: string
}

export type SessionDetail = { id: string; updatedAt: string; fields: SessionFields; items: SessionItem[] }

export const MAX_SESSION_ITEMS = 50

export function emptySessionFields(title: string, sessionDate: string | null): SessionFields {
  return { title, sessionDate, ageGroup: '', playerCount: null, objective: '', notes: '' }
}
