import { describe, expect, it } from 'vitest'
import { t } from '.'

describe('t()', () => {
  it('returns Serbian strings', () => {
    expect(t('nav.dashboard')).toBe('Početna')
  })

  it('interpolates params', () => {
    expect(t('sessions.total', { minutes: '45 minuta' })).toBe('Ukupno: 45 minuta')
  })

  it('uses Serbian plural rules', () => {
    expect(t('count.minutes', { count: 1 })).toBe('1 minut')
    expect(t('count.minutes', { count: 21 })).toBe('21 minut')
    expect(t('count.minutes', { count: 3 })).toBe('3 minuta')
    expect(t('count.minutes', { count: 15 })).toBe('15 minuta')
  })
})
