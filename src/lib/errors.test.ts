import { describe, expect, it } from 'vitest'
import { AppError, toAppError } from './errors'

describe('toAppError', () => {
  it('maps database business errors', () => {
    expect(toAppError({ message: 'last_legend', code: 'P0001' }).messageKey).toBe('errors.lastLegend')
    expect(toAppError({ message: 'category_not_empty' }).messageKey).toBe('errors.categoryNotEmpty')
  })
  it('maps constraint, network and unknown errors', () => {
    expect(toAppError({ code: '23514', message: 'violates check constraint' }).messageKey).toBe('errors.validation')
    expect(toAppError(new TypeError('Failed to fetch')).messageKey).toBe('errors.network')
    expect(toAppError(new Error('boom')).messageKey).toBe('errors.generic')
  })
  it('passes AppError through', () => {
    const error = new AppError('errors.notFound')
    expect(toAppError(error)).toBe(error)
  })
})
