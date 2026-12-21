import { z } from 'zod'
import type { MessageKey } from '@/i18n'
import { migrateBoardDocument } from '@/domain/board/schemas'
import { exerciseFieldsSchema } from '@/domain/exercise/schemas'
import { emptyExerciseFields } from '@/domain/exercise/types'
import type { ExerciseSnapshot, SessionFields } from './types'

const msg = (key: MessageKey) => ({ error: key })

/** Session form → database payload. Mirrors the CHECK constraints of training_sessions. */
export const sessionFieldsSchema = z.object({
  title: z.string().trim().min(1, msg('validation.required')).max(120, msg('validation.tooLong')),
  sessionDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, msg('validation.date'))
    .nullable(),
  ageGroup: z.string().trim().max(30, msg('validation.tooLong')),
  playerCount: z.number(msg('validation.number')).int(msg('validation.number')).min(1, msg('validation.range')).max(60, msg('validation.range')).nullable(),
  objective: z.string().max(2000, msg('validation.tooLong')),
  notes: z.string().max(5000, msg('validation.tooLong')),
})

export type SessionFieldErrors = Partial<Record<keyof SessionFields, MessageKey>>

export function sessionFieldErrors(fields: SessionFields): SessionFieldErrors {
  const result = sessionFieldsSchema.safeParse(fields)
  if (result.success) return {}
  const errors: SessionFieldErrors = {}
  for (const issue of result.error.issues) errors[issue.path[0] as keyof SessionFields] ??= issue.message as MessageKey
  return errors
}

export const sessionNotesSchema = z.string().max(2000)
export const itemDurationSchema = z.number().int().min(1).max(300).nullable()

/** Reads a stored snapshot; missing form fields get their empty values, an invalid board makes it unreadable (null). */
export function parseSnapshot(raw: unknown): ExerciseSnapshot | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>
  const document = migrateBoardDocument(r.document)
  if (!document) return null
  const title = typeof (r.fields as { title?: unknown } | undefined)?.title === 'string' ? ((r.fields as { title: string }).title) : ''
  const fields = exerciseFieldsSchema.safeParse({ ...emptyExerciseFields(title), ...(r.fields as object) })
  if (!fields.success) return null
  return { schemaVersion: 1, fields: fields.data, legendId: typeof r.legendId === 'string' ? r.legendId : null, document }
}
