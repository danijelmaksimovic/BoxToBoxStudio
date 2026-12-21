import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Clock, Copy, FlaskConical, Plus, Search, SlidersHorizontal, Trash2, Users } from 'lucide-react'
import { t } from '@/i18n'
import { useAuth } from '@/app/auth/useAuth'
import { RequiresDatabase } from '@/app/auth/RequiresDatabase'
import { createBoardDocument, preferredOrientation } from '@/domain/board/document'
import {
  EMPTY_FILTERS,
  EXERCISE_SORTS,
  activeFilterCount,
  filterExercises,
  usedValues,
  type ExerciseFilters,
  type ExerciseSort,
} from '@/domain/exercise/filters'
import { AGE_GROUPS, EQUIPMENT_SUGGESTIONS, type ExerciseCategory, type ExerciseSummary } from '@/domain/exercise/types'
import { BoardPreview } from '@/features/board/editor/BoardCanvas'
import { errorMessage, useLegends } from '@/features/legends/queries'
import { Button } from '@/ui/Button'
import { buttonClasses } from '@/ui/buttonClasses'
import { Card } from '@/ui/Card'
import { ConfirmDialog } from '@/ui/ConfirmDialog'
import { Dialog } from '@/ui/Dialog'
import { EmptyState } from '@/ui/EmptyState'
import { SelectField } from '@/ui/form'
import { Menu } from '@/ui/Menu'
import { PageHeader } from '@/ui/PageHeader'
import { Spinner } from '@/ui/Spinner'
import { ChipsInput, NumberField } from './ExerciseForm'
import { exerciseMeta } from './meta'
import { useCreateExercise, useDeleteExercise, useDuplicateExercise, useExerciseCategories, useExercises } from './queries'

export function ExercisesPage() {
  const { status } = useAuth()
  return (
    <>
      <PageHeader
        title={t('exercises.title')}
        subtitle={t('exercises.subtitle')}
        actions={
          <>
            <Link to="/exercises/scratch" className={buttonClasses('secondary')}>
              <FlaskConical className="size-4" aria-hidden="true" />
              {t('exercises.scratch')}
            </Link>
            {status !== 'local' && <NewExerciseButton />}
          </>
        }
      />
      {status === 'local' ? <RequiresDatabase /> : <Library />}
    </>
  )
}

export function NewExerciseButton({ categoryId = null }: { categoryId?: string | null }) {
  const legends = useLegends()
  const create = useCreateExercise()
  const navigate = useNavigate()
  const legendId = legends.data?.find((l) => l.isDefault)?.id ?? legends.data?.[0]?.id ?? null
  return (
    <Button
      disabled={create.isPending || legends.isPending}
      onClick={() =>
        create.mutate(
          { title: t('exercises.defaultTitle'), categoryId, legendId, document: createBoardDocument('full', preferredOrientation()) },
          { onSuccess: (id) => navigate(`/exercises/${id}`) },
        )
      }
    >
      <Plus className="size-4" aria-hidden="true" />
      {t('exercises.newExercise')}
    </Button>
  )
}

/** Search, filters and sort live in the address, so they survive opening an exercise and coming back. */
function useLibraryParams() {
  const [params, setParams] = useSearchParams()
  const num = (key: string) => {
    const v = Number(params.get(key))
    return params.get(key) && Number.isFinite(v) ? v : null
  }
  const filters: ExerciseFilters = {
    query: params.get('q') ?? '',
    categoryId: params.get('cat'),
    ageGroup: params.get('age'),
    players: num('players'),
    durationFrom: num('from'),
    durationTo: num('to'),
    equipment: params.getAll('eq'),
  }
  const sortParam = params.get('sort') as ExerciseSort | null
  const sort: ExerciseSort = sortParam && EXERCISE_SORTS.includes(sortParam) ? sortParam : 'updated'
  const update = (next: ExerciseFilters, nextSort: ExerciseSort = sort) => {
    const p = new URLSearchParams()
    if (next.query) p.set('q', next.query)
    if (next.categoryId) p.set('cat', next.categoryId)
    if (next.ageGroup) p.set('age', next.ageGroup)
    if (next.players !== null) p.set('players', String(next.players))
    if (next.durationFrom !== null) p.set('from', String(next.durationFrom))
    if (next.durationTo !== null) p.set('to', String(next.durationTo))
    for (const e of next.equipment) p.append('eq', e)
    if (nextSort !== 'updated') p.set('sort', nextSort)
    setParams(p, { replace: true })
  }
  return { filters, sort, update }
}

function Library() {
  const exercises = useExercises()
  const categories = useExerciseCategories()
  const { filters, sort, update } = useLibraryParams()
  const [filtersOpen, setFiltersOpen] = useState(false)
  const list = useMemo(() => filterExercises(exercises.data ?? [], filters, sort), [exercises.data, filters, sort])
  const active = activeFilterCount(filters)
  const categoryName = useMemo(() => new Map((categories.data ?? []).map((c) => [c.id, c.name])), [categories.data])

  if (exercises.isPending) return <Spinner />
  if (exercises.isError)
    return (
      <Card>
        <EmptyState
          title={t('exercises.loadError')}
          description={errorMessage(exercises.error)}
          action={
            <Button variant="secondary" onClick={() => void exercises.refetch()}>
              {t('common.retry')}
            </Button>
          }
        />
      </Card>
    )
  if (exercises.data.length === 0)
    return (
      <Card>
        <EmptyState title={t('exercises.empty')} action={<NewExerciseButton />} />
      </Card>
    )

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <label className="relative min-w-0 flex-1 basis-60">
          <span className="sr-only">{t('common.search')}</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            type="search"
            value={filters.query}
            placeholder={t('exercises.searchPlaceholder')}
            onChange={(e) => update({ ...filters, query: e.target.value })}
            className="h-11 w-full rounded-lg border border-border bg-surface pr-3 pl-9 placeholder:text-muted"
          />
        </label>
        <Button variant="secondary" onClick={() => setFiltersOpen(true)}>
          <SlidersHorizontal className="size-4" aria-hidden="true" />
          {t('exercises.filters')}
          {active > 0 && <span className="rounded-full bg-accent px-1.5 text-xs text-accent-fg">{active}</span>}
        </Button>
        <select
          aria-label={t('exercises.sort')}
          value={sort}
          onChange={(e) => update(filters, e.target.value as ExerciseSort)}
          className="h-11 rounded-lg border border-border bg-surface px-3 text-sm"
        >
          {EXERCISE_SORTS.map((s) => (
            <option key={s} value={s}>
              {t(`exercises.sorts.${s}`)}
            </option>
          ))}
        </select>
      </div>

      <div className="mb-3 flex items-center gap-3 text-sm text-muted">
        <span role="status">{t('exercises.resultCount', { count: list.length })}</span>
        {(active > 0 || filters.query) && (
          <button type="button" className="text-accent underline" onClick={() => update(EMPTY_FILTERS)}>
            {t('exercises.clearFilters')}
          </button>
        )}
      </div>

      {list.length === 0 ? (
        <Card>
          <EmptyState title={t('exercises.noResults')} />
        </Card>
      ) : (
        <ExerciseGrid list={list} categoryName={categoryName} />
      )}

      <Dialog open={filtersOpen} onClose={() => setFiltersOpen(false)} title={t('exercises.filters')}>
        <FiltersForm filters={filters} onChange={update} categories={categories.data ?? []} exercises={exercises.data} />
      </Dialog>
    </>
  )
}

function FiltersForm({
  filters,
  onChange,
  categories,
  exercises,
}: {
  filters: ExerciseFilters
  onChange: (f: ExerciseFilters) => void
  categories: ExerciseCategory[]
  exercises: ExerciseSummary[]
}) {
  const set = (patch: Partial<ExerciseFilters>) => onChange({ ...filters, ...patch })
  const ages = usedValues(exercises, (e) => [e.ageGroup])
  const ageOptions = [...AGE_GROUPS.filter((a) => ages.includes(a)), ...ages.filter((a) => !(AGE_GROUPS as readonly string[]).includes(a))]
  const equipment = usedValues(exercises, (e) => e.equipment)
  return (
    <div className="flex flex-col gap-5">
      <SelectField label={t('exercises.fields.category')} value={filters.categoryId ?? ''} onChange={(e) => set({ categoryId: e.target.value || null })}>
        <option value="">{t('exercises.anyCategory')}</option>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </SelectField>
      <SelectField label={t('exercises.fields.ageGroup')} value={filters.ageGroup ?? ''} onChange={(e) => set({ ageGroup: e.target.value || null })}>
        <option value="">{t('exercises.anyAge')}</option>
        {ageOptions.map((a) => (
          <option key={a} value={a}>
            {a}
          </option>
        ))}
      </SelectField>
      <NumberField label={t('exercises.fields.players')} min={1} max={60} value={filters.players} onChange={(players) => set({ players })} />
      <div className="grid grid-cols-2 gap-4">
        <NumberField label={t('exercises.fields.durationFrom')} min={1} max={300} value={filters.durationFrom} onChange={(durationFrom) => set({ durationFrom })} />
        <NumberField label={t('exercises.fields.durationTo')} min={1} max={300} value={filters.durationTo} onChange={(durationTo) => set({ durationTo })} />
      </div>
      <ChipsInput
        label={t('exercises.fields.equipment')}
        values={filters.equipment}
        suggestions={equipment.length ? equipment : EQUIPMENT_SUGGESTIONS}
        maxLength={40}
        onChange={(eq) => set({ equipment: eq })}
      />
      <Button variant="secondary" onClick={() => onChange({ ...EMPTY_FILTERS, query: filters.query })}>
        {t('exercises.clearFilters')}
      </Button>
    </div>
  )
}

function ExerciseGrid({ list, categoryName }: { list: ExerciseSummary[]; categoryName: Map<string, string> }) {
  const navigate = useNavigate()
  const remove = useDeleteExercise()
  const duplicate = useDuplicateExercise()
  const [deleting, setDeleting] = useState<ExerciseSummary | null>(null)
  return (
    <>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((e) => {
          const { players, duration } = exerciseMeta(e)
          return (
            <li key={e.id}>
              <Card className="flex h-full flex-col overflow-hidden">
                <Link to={`/exercises/${e.id}`} className="block bg-surface-2" tabIndex={-1} aria-hidden="true">
                  {e.board ? <BoardPreview document={e.board} className="aspect-[3/2] w-full" /> : <div className="aspect-[3/2]" />}
                </Link>
                <div className="flex flex-1 items-start gap-2 p-3">
                  <div className="min-w-0 flex-1">
                    <Link to={`/exercises/${e.id}`} className="block truncate font-semibold hover:underline">
                      {e.title}
                    </Link>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                      {e.categoryId && categoryName.get(e.categoryId) && (
                        <span className="rounded-full bg-accent-soft px-2 py-0.5 font-medium text-accent">{categoryName.get(e.categoryId)}</span>
                      )}
                      {duration && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="size-3.5" aria-hidden="true" />
                          {duration}
                        </span>
                      )}
                      {players && (
                        <span className="inline-flex items-center gap-1">
                          <Users className="size-3.5" aria-hidden="true" />
                          {players}
                        </span>
                      )}
                      {e.ageGroup && <span>{e.ageGroup}</span>}
                    </p>
                    {e.tags.length > 0 && <p className="mt-1.5 truncate text-xs text-muted">{e.tags.map((tag) => `#${tag}`).join(' ')}</p>}
                  </div>
                  <Menu
                    label={`${t('common.actions')}: ${e.title}`}
                    items={[
                      {
                        label: t('exercises.duplicate'),
                        icon: <Copy className="size-4" />,
                        onSelect: () => duplicate.mutate(e.id, { onSuccess: ({ id }) => navigate(`/exercises/${id}`) }),
                      },
                      { label: t('exercises.deleteExercise'), icon: <Trash2 className="size-4" />, danger: true, onSelect: () => setDeleting(e) },
                    ]}
                  />
                </div>
              </Card>
            </li>
          )
        })}
      </ul>
      <ConfirmDialog
        open={deleting !== null}
        title={t('exercises.deleteExercise')}
        confirmLabel={t('common.delete')}
        danger
        busy={remove.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSettled: () => setDeleting(null) })}
      >
        {deleting && t('exercises.deleteText', { name: deleting.title })}
      </ConfirmDialog>
    </>
  )
}
