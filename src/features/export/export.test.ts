import { describe, expect, it } from 'vitest'
import { emptyExerciseFields } from '@/domain/exercise/types'
import { exerciseFacts } from './facts'
import { fileSlug } from './files'

describe('export helpers', () => {
  it('turns Serbian titles into safe file names', () => {
    expect(fileSlug('Rondo 4v2 – đak, šut, čuvanje, ćup, žuto')).toBe('rondo-4v2-dak-sut-cuvanje-cup-zuto')
    expect(fileSlug('  ***  ')).toBe('box-to-box')
    expect(fileSlug('a'.repeat(100))).toHaveLength(60)
  })

  it('lists only the facts that are filled in', () => {
    const fields = { ...emptyExerciseFields('Rondo'), ageGroup: 'U12', playersMin: 6, playersMax: 8, durationMin: 20, areaLengthM: 30, areaWidthM: 20 }
    expect(exerciseFacts({ fields, categoryName: 'Posed lopte' })).toEqual(['Posed lopte', 'U12', 'Broj igrača: 6–8', '20 minuta', '30 × 20 m'])
    expect(exerciseFacts({ fields: { ...fields, playersMax: 6 }, categoryName: null })[1]).toBe('Broj igrača: 6')
    expect(exerciseFacts({ fields: emptyExerciseFields('Prazno'), categoryName: null })).toEqual([])
  })
})
