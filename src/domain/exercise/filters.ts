import type { ExerciseSummary } from './types'

export const EXERCISE_SORTS = ['updated', 'name', 'duration'] as const
export type ExerciseSort = (typeof EXERCISE_SORTS)[number]

export type ExerciseFilters = {
  query: string
  categoryId: string | null
  ageGroup: string | null
  players: number | null
  durationFrom: number | null
  durationTo: number | null
  equipment: string[]
}

export const EMPTY_FILTERS: ExerciseFilters = {
  query: '',
  categoryId: null,
  ageGroup: null,
  players: null,
  durationFrom: null,
  durationTo: null,
  equipment: [],
}

/** Lower case without diacritics: "Čunjevi", "cunjevi" and "ĆUNJEVI" all match; đ and dj are the same. */
export function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/dj/g, 'd')
    .trim()
}

/** Number of active filters, not counting the text search. */
export function activeFilterCount(f: ExerciseFilters): number {
  return [f.categoryId, f.ageGroup, f.players, f.durationFrom ?? f.durationTo].filter((v) => v !== null).length + (f.equipment.length ? 1 : 0)
}

/** An exercise matches when every word of the query is in its title or tags and every active filter fits. Unknown values never match an active filter. */
export function matchesFilters(e: ExerciseSummary, f: ExerciseFilters): boolean {
  const words = normalizeText(f.query).split(/\s+/).filter(Boolean)
  if (words.length) {
    const haystack = normalizeText([e.title, ...e.tags].join(' '))
    if (!words.every((w) => haystack.includes(w))) return false
  }
  if (f.categoryId !== null && e.categoryId !== f.categoryId) return false
  if (f.ageGroup !== null && normalizeText(e.ageGroup) !== normalizeText(f.ageGroup)) return false
  if (f.players !== null) {
    if (e.playersMin === null && e.playersMax === null) return false
    if (f.players < (e.playersMin ?? 1) || f.players > (e.playersMax ?? 60)) return false
  }
  if (f.durationFrom !== null || f.durationTo !== null) {
    if (e.durationMin === null) return false
    if (e.durationMin < (f.durationFrom ?? 0) || e.durationMin > (f.durationTo ?? Infinity)) return false
  }
  if (f.equipment.length) {
    const own = new Set(e.equipment.map(normalizeText))
    if (!f.equipment.every((item) => own.has(normalizeText(item)))) return false
  }
  return true
}

const byName = new Intl.Collator('sr-Latn', { sensitivity: 'base', numeric: true })

export function sortExercises(list: ExerciseSummary[], sort: ExerciseSort): ExerciseSummary[] {
  const copy = [...list]
  if (sort === 'name') return copy.sort((a, b) => byName.compare(a.title, b.title))
  if (sort === 'duration')
    return copy.sort((a, b) => (a.durationMin ?? Infinity) - (b.durationMin ?? Infinity) || byName.compare(a.title, b.title))
  return copy.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export function filterExercises(list: ExerciseSummary[], f: ExerciseFilters, sort: ExerciseSort): ExerciseSummary[] {
  return sortExercises(
    list.filter((e) => matchesFilters(e, f)),
    sort,
  )
}

/** Distinct values used across the library (for filter choices), sorted by name. */
export function usedValues(list: ExerciseSummary[], pick: (e: ExerciseSummary) => string[]): string[] {
  const seen = new Map<string, string>()
  for (const e of list) for (const v of pick(e)) if (v.trim() && !seen.has(normalizeText(v))) seen.set(normalizeText(v), v.trim())
  return [...seen.values()].sort(byName.compare)
}
