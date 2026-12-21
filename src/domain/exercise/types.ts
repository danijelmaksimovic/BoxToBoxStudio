import type { BoardDocument } from '@/domain/board/types'

export const AGE_GROUPS = ['U7', 'U8', 'U9', 'U10', 'U11', 'U12', 'U13', 'U14', 'U15', 'U16', 'U17', 'U18', 'U19', 'Seniori'] as const
export const EQUIPMENT_SUGGESTIONS = ['Lopte', 'Čunjevi', 'Markeri', 'Prsluci', 'Mini golovi', 'Golovi', 'Lestve', 'Motke', 'Obruči', 'Lutke', 'Ograde'] as const

/** The system categories created by the exercises migration (same keys, names and order). */
export const SYSTEM_CATEGORIES = [
  ['warm_up', 'Zagrevanje'],
  ['technical', 'Tehnika'],
  ['tactical', 'Taktika'],
  ['rondo', 'Rondo'],
  ['possession', 'Posed lopte'],
  ['finishing', 'Završnica'],
  ['attacking', 'Napad'],
  ['defending', 'Odbrana'],
  ['transitions', 'Tranzicija'],
  ['set_pieces', 'Prekidi'],
  ['physical', 'Kondicija'],
] as const

export const ATTACHMENT_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as const
export type AttachmentMime = keyof typeof ATTACHMENT_TYPES
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024
export const MAX_ATTACHMENTS = 20

export const LONG_TEXT_FIELDS = ['objective', 'organization', 'instructions', 'coachingPoints', 'variations', 'progressions', 'notes'] as const
export type LongTextField = (typeof LONG_TEXT_FIELDS)[number]

export type ExerciseCategory = { id: string; name: string; systemKey: string | null; sortOrder: number }

/** Everything the coach edits in the exercise form (the board is edited separately). */
export type ExerciseFields = {
  title: string
  categoryId: string | null
  ageGroup: string
  playersMin: number | null
  playersMax: number | null
  durationMin: number | null
  areaLengthM: number | null
  areaWidthM: number | null
  equipment: string[]
  tags: string[]
} & Record<LongTextField, string>

export type ExerciseSummary = Pick<
  ExerciseFields,
  'title' | 'categoryId' | 'ageGroup' | 'playersMin' | 'playersMax' | 'durationMin' | 'equipment' | 'tags'
> & { id: string; createdAt: string; updatedAt: string; board: BoardDocument | null }

export type ExerciseAttachment = {
  id: string
  storagePath: string
  mimeType: AttachmentMime
  sizeBytes: number
  caption: string
  sortOrder: number
}

export type ExerciseDetail = {
  id: string
  updatedAt: string
  /** latest change of the exercise or its board: the library version a session copy refers to */
  versionAt: string
  fields: ExerciseFields
  board: { id: string; legendId: string | null; document: BoardDocument }
  attachments: ExerciseAttachment[]
}

export function emptyExerciseFields(title: string, categoryId: string | null = null): ExerciseFields {
  return {
    title,
    categoryId,
    ageGroup: '',
    playersMin: null,
    playersMax: null,
    durationMin: null,
    areaLengthM: null,
    areaWidthM: null,
    equipment: [],
    tags: [],
    objective: '',
    organization: '',
    instructions: '',
    coachingPoints: '',
    variations: '',
    progressions: '',
    notes: '',
  }
}
