import { describe, expect, it } from 'vitest'
import { EMPTY_FILTERS, activeFilterCount, filterExercises, normalizeText, usedValues } from './filters'
import { attachmentProblem, exerciseFieldErrors, exerciseFieldsSchema } from './schemas'
import { emptyExerciseFields, type ExerciseSummary } from './types'

function ex(id: string, patch: Partial<ExerciseSummary> = {}): ExerciseSummary {
  return {
    id,
    title: id,
    categoryId: null,
    ageGroup: '',
    playersMin: null,
    playersMax: null,
    durationMin: null,
    equipment: [],
    tags: [],
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
    board: null,
    ...patch,
  }
}

const library = [
  ex('Rondo 4v2', { categoryId: 'rondo', tags: ['pressing'], playersMin: 6, playersMax: 6, durationMin: 12, equipment: ['Lopte', 'Čunjevi'], updatedAt: '2026-12-03T10:00:00Z', ageGroup: 'U12' }),
  ex('Završnica sa krila', { categoryId: 'finishing', tags: ['centaršut'], playersMin: 8, playersMax: 14, durationMin: 20, equipment: ['Lopte', 'Golovi'], updatedAt: '2026-12-02T10:00:00Z' }),
  ex('Đački posed', { categoryId: 'possession', durationMin: 5, updatedAt: '2026-12-04T10:00:00Z' }),
]

describe('exercise search and filters', () => {
  it('ignores case and diacritics (č/ć/š/ž/đ, dj)', () => {
    expect(normalizeText('ČUNJEVI Ćošak Šut Žuti Đorđe')).toBe('cunjevi cosak sut zuti dorde')
    expect(normalizeText('Djordje')).toBe(normalizeText('Đorđe'))
    const titles = (query: string) => filterExercises(library, { ...EMPTY_FILTERS, query }, 'name').map((e) => e.title)
    expect(titles('zavrsnica')).toEqual(['Završnica sa krila'])
    expect(titles('centarsut')).toEqual(['Završnica sa krila'])
    expect(titles('djacki')).toEqual(['Đački posed'])
    expect(titles('rondo press')).toEqual(['Rondo 4v2'])
    expect(titles('rondo krila')).toEqual([])
  })

  it('filters by category, age, players, duration and equipment', () => {
    const ids = (f: Partial<typeof EMPTY_FILTERS>) => filterExercises(library, { ...EMPTY_FILTERS, ...f }, 'name').map((e) => e.title)
    expect(ids({ categoryId: 'rondo' })).toEqual(['Rondo 4v2'])
    expect(ids({ ageGroup: 'u12' })).toEqual(['Rondo 4v2'])
    expect(ids({ players: 10 })).toEqual(['Završnica sa krila'])
    expect(ids({ players: 6 })).toEqual(['Rondo 4v2'])
    expect(ids({ durationFrom: 10 })).toEqual(['Rondo 4v2', 'Završnica sa krila'])
    expect(ids({ durationTo: 12 })).toEqual(['Đački posed', 'Rondo 4v2'])
    expect(ids({ equipment: ['cunjevi', 'Lopte'] })).toEqual(['Rondo 4v2'])
    expect(activeFilterCount({ ...EMPTY_FILTERS, query: 'x', players: 4, durationTo: 10, equipment: ['Lopte'] })).toBe(3)
  })

  it('sorts by last change, name and duration', () => {
    expect(filterExercises(library, EMPTY_FILTERS, 'updated').map((e) => e.durationMin)).toEqual([5, 12, 20])
    expect(filterExercises(library, EMPTY_FILTERS, 'name').map((e) => e.title)).toEqual(['Đački posed', 'Rondo 4v2', 'Završnica sa krila'])
    expect(filterExercises([...library, ex('Bez trajanja')], EMPTY_FILTERS, 'duration').map((e) => e.durationMin)).toEqual([5, 12, 20, null])
    expect(usedValues(library, (e) => e.equipment)).toEqual(['Čunjevi', 'Golovi', 'Lopte'])
  })
})

describe('exercise validation', () => {
  it('cleans the form for saving', () => {
    const parsed = exerciseFieldsSchema.parse({ ...emptyExerciseFields('  Rondo  '), tags: ['Rondo', 'rondo ', 'Pres'], equipment: ['Lopte', 'Lopte'] })
    expect(parsed).toMatchObject({ title: 'Rondo', tags: ['rondo', 'pres'], equipment: ['Lopte'] })
  })

  it('reports field errors', () => {
    expect(exerciseFieldErrors(emptyExerciseFields('Rondo'))).toEqual({})
    expect(exerciseFieldErrors({ ...emptyExerciseFields(' '), playersMin: 10, playersMax: 4, durationMin: 0, objective: 'x'.repeat(5001) })).toEqual({
      title: 'validation.required',
      playersMax: 'validation.playersRange',
      durationMin: 'validation.range',
      objective: 'validation.tooLong',
    })
    expect(exerciseFieldErrors({ ...emptyExerciseFields('x'), playersMin: 2.5 })).toEqual({ playersMin: 'validation.number' })
  })

  it('accepts only JPEG, PNG and WebP images up to 10 MB', () => {
    expect(attachmentProblem({ type: 'image/png', size: 1000 })).toBeNull()
    expect(attachmentProblem({ type: 'image/gif', size: 1000 })).toBe('exercises.attachments.wrongType')
    expect(attachmentProblem({ type: 'image/jpeg', size: 11 * 1024 * 1024 })).toBe('exercises.attachments.tooLarge')
  })
})
