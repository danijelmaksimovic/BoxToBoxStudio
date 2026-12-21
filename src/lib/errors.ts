import type { MessageKey } from '@/i18n'

/** Error with a translatable message. Everything thrown by the API layer is an AppError. */
export class AppError extends Error {
  readonly messageKey: MessageKey
  constructor(messageKey: MessageKey, options?: { cause?: unknown }) {
    super(messageKey, options)
    this.name = 'AppError'
    this.messageKey = messageKey
  }
}

/** Stable business error keys raised by database functions (see supabase/migrations). */
const DB_ERRORS: Record<string, MessageKey> = {
  last_legend: 'errors.lastLegend',
  legend_not_found: 'errors.notFound',
  category_not_found: 'errors.notFound',
  category_not_empty: 'errors.categoryNotEmpty',
  custom_category_protected: 'errors.customCategoryProtected',
  category_not_in_legend: 'errors.validation',
  unsupported_format: 'import.wrongFormat',
  unknown_category: 'import.unknownCategory',
  invalid_board_document: 'errors.validation',
  board_not_found: 'errors.notFound',
  exercise_not_found: 'errors.notFound',
  attachment_limit: 'errors.attachmentLimit',
  invalid_attachment_path: 'errors.validation',
  session_not_found: 'errors.notFound',
  invalid_snapshot: 'errors.validation',
  invalid_order: 'errors.validation',
  session_item_limit: 'errors.sessionItemLimit',
}

type ErrorLike = { message?: string; code?: string; name?: string }

export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error
  const e = (error ?? {}) as ErrorLike
  const known = e.message ? DB_ERRORS[e.message] : undefined
  if (known) return new AppError(known, { cause: error })
  if (e.code === '23514' || e.code === '22P02' || e.code === '23502') return new AppError('errors.validation', { cause: error })
  if (e.name === 'TypeError' || /fetch|network/i.test(e.message ?? '')) return new AppError('errors.network', { cause: error })
  return new AppError('errors.generic', { cause: error })
}
