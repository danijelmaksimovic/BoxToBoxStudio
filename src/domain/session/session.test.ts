import { describe, expect, it } from 'vitest'
import { createBoardDocument } from '@/domain/board/document'
import { emptyExerciseFields } from '@/domain/exercise/types'
import { parseSnapshot, sessionFieldErrors } from './schemas'
import { createSnapshot, filterSessions, sourceState, todayIso, totalMinutes } from './session'
import { emptySessionFields, type SessionSummary } from './types'

const summary = (id: string, sessionDate: string | null, updatedAt = '2026-12-01T10:00:00Z'): SessionSummary => ({
  id,
  title: id,
  sessionDate,
  itemCount: 0,
  totalMinutes: 0,
  updatedAt,
})

describe('sessions', () => {
  it('sums durations and sorts by date (undated last)', () => {
    expect(totalMinutes([{ durationMin: 10 }, { durationMin: null }, { durationMin: 25 }])).toBe(35)
    const list = [summary('Bez datuma', null), summary('Ponedeljak', '2026-12-21'), summary('Utorak', '2026-12-22'), summary('Utorak 2', '2026-12-22', '2026-12-02T10:00:00Z')]
    expect(filterSessions(list, '').map((s) => s.id)).toEqual(['Utorak 2', 'Utorak', 'Ponedeljak', 'Bez datuma'])
    expect(filterSessions(list, 'utorak 2').map((s) => s.id)).toEqual(['Utorak 2'])
    expect(todayIso(new Date(2026, 0, 5))).toBe('2026-01-05')
  })

  it('tells whether the library original changed or was deleted', () => {
    const base = { sourceExerciseId: 'ex', sourceDeleted: false, snapshotTakenAt: '2026-12-01T10:00:00.000Z' }
    expect(sourceState({ ...base, sourceExerciseId: null, sourceUpdatedAt: null })).toBe('none')
    expect(sourceState({ ...base, sourceUpdatedAt: '2026-12-01T10:00:00.500Z' })).toBe('current')
    expect(sourceState({ ...base, sourceUpdatedAt: '2026-12-02T10:00:00Z' })).toBe('changed')
    expect(sourceState({ ...base, sourceUpdatedAt: '2026-12-02T10:00:00Z', sourceDeleted: true })).toBe('deleted')
    expect(sourceState({ ...base, sourceUpdatedAt: null })).toBe('deleted')
  })

  it('reads snapshots and rejects unreadable ones', () => {
    const snap = createSnapshot({ ...emptyExerciseFields('Rondo'), durationMin: 12 }, 'legend', createBoardDocument('half'))
    expect(parseSnapshot(JSON.parse(JSON.stringify(snap)))).toEqual(snap)
    // older or partial copies get empty values for missing fields
    expect(parseSnapshot({ schemaVersion: 1, fields: { title: 'Igra' }, legendId: null, document: createBoardDocument() })?.fields).toEqual(emptyExerciseFields('Igra'))
    expect(parseSnapshot({ schemaVersion: 1, fields: { title: 'Igra' }, document: { elements: [] } })).toBeNull()
    expect(parseSnapshot(null)).toBeNull()
  })

  it('validates the session form', () => {
    expect(sessionFieldErrors(emptySessionFields('Utorak', '2026-12-22'))).toEqual({})
    expect(sessionFieldErrors({ ...emptySessionFields(' ', 'x'), playerCount: 0 })).toEqual({
      title: 'validation.required',
      sessionDate: 'validation.date',
      playerCount: 'validation.range',
    })
  })
})
