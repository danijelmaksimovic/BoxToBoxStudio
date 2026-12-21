import { z } from 'zod'
import type { MessageKey } from '@/i18n'
import { ATTACHMENT_TYPES, MAX_ATTACHMENT_BYTES, type ExerciseFields } from './types'

const msg = (key: MessageKey) => ({ error: key })

const longText = z.string().max(5000, msg('validation.tooLong'))
const int = (min: number, max: number) =>
  z.number(msg('validation.number')).int(msg('validation.number')).min(min, msg('validation.range')).max(max, msg('validation.range')).nullable()
const metres = z.number(msg('validation.number')).min(1, msg('validation.range')).max(120, msg('validation.range')).nullable()
const chips = (items: number, length: number, lower = false) =>
  z
    .array(z.string().trim().min(1).max(length, msg('validation.tooLong')))
    .max(items, msg('validation.tooMany'))
    .transform((list) => [...new Set(list.map((v) => (lower ? v.toLowerCase() : v)))])

/** Exercise form → database payload. Mirrors the CHECK constraints of the exercises table. */
export const exerciseFieldsSchema = z
  .object({
    title: z.string().trim().min(1, msg('validation.required')).max(120, msg('validation.tooLong')),
    categoryId: z.string().nullable(),
    ageGroup: z.string().trim().max(30, msg('validation.tooLong')),
    playersMin: int(1, 60),
    playersMax: int(1, 60),
    durationMin: int(1, 300),
    areaLengthM: metres,
    areaWidthM: metres,
    equipment: chips(30, 40),
    tags: chips(20, 30, true),
    objective: longText,
    organization: longText,
    instructions: longText,
    coachingPoints: longText,
    variations: longText,
    progressions: longText,
    notes: longText,
  })
  .refine((f) => f.playersMin === null || f.playersMax === null || f.playersMin <= f.playersMax, {
    ...msg('validation.playersRange'),
    path: ['playersMax'],
  })

export type FieldErrors = Partial<Record<keyof ExerciseFields, MessageKey>>

/** First error message per field, for showing next to the inputs. */
export function exerciseFieldErrors(fields: ExerciseFields): FieldErrors {
  const result = exerciseFieldsSchema.safeParse(fields)
  if (result.success) return {}
  const errors: FieldErrors = {}
  for (const issue of result.error.issues) {
    const key = issue.path[0] as keyof ExerciseFields
    errors[key] ??= (/^[a-z]+(\.[a-zA-Z]+)+$/.test(issue.message) ? issue.message : 'validation.range') as MessageKey
  }
  return errors
}

/** Checks a picked image before upload; returns an error message key or null. */
export function attachmentProblem(file: { type: string; size: number }): MessageKey | null {
  if (!(file.type in ATTACHMENT_TYPES)) return 'exercises.attachments.wrongType'
  if (file.size > MAX_ATTACHMENT_BYTES) return 'exercises.attachments.tooLarge'
  if (file.size === 0) return 'exercises.attachments.wrongType'
  return null
}
