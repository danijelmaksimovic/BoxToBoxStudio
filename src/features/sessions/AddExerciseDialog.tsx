import { useMemo, useState } from 'react'
import { Plus, Search } from 'lucide-react'
import { t } from '@/i18n'
import { EMPTY_FILTERS, filterExercises } from '@/domain/exercise/filters'
import { BoardPreview } from '@/features/board/editor/BoardCanvas'
import { exerciseMeta } from '@/features/exercises/meta'
import { useExerciseCategories, useExercises } from '@/features/exercises/queries'
import { errorMessage } from '@/features/legends/queries'
import { Dialog } from '@/ui/Dialog'
import { Spinner } from '@/ui/Spinner'
import { showToast } from '@/ui/toast'
import { useSessionItemActions } from './queries'

/** Picks exercises from the library; each one is copied into the session. Stays open to add several. */
export function AddExerciseDialog({ sessionId, open, onClose }: { sessionId: string; open: boolean; onClose: () => void }) {
  const exercises = useExercises()
  const categories = useExerciseCategories()
  const { add } = useSessionItemActions(sessionId)
  const [query, setQuery] = useState('')
  const [categoryId, setCategoryId] = useState<string | null>(null)
  const list = useMemo(() => filterExercises(exercises.data ?? [], { ...EMPTY_FILTERS, query, categoryId }, 'name'), [exercises.data, query, categoryId])

  return (
    <Dialog open={open} onClose={onClose} title={t('sessions.addTitle')}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          <label className="relative min-w-0 flex-1 basis-48">
            <span className="sr-only">{t('common.search')}</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={query}
              placeholder={t('exercises.searchPlaceholder')}
              onChange={(e) => setQuery(e.target.value)}
              className="h-11 w-full rounded-lg border border-border bg-surface pr-3 pl-9 placeholder:text-muted"
            />
          </label>
          <select
            aria-label={t('exercises.fields.category')}
            value={categoryId ?? ''}
            onChange={(e) => setCategoryId(e.target.value || null)}
            className="h-11 rounded-lg border border-border bg-surface px-3 text-sm"
          >
            <option value="">{t('exercises.anyCategory')}</option>
            {(categories.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {exercises.isPending ? (
          <Spinner />
        ) : exercises.isError ? (
          <p className="text-sm text-danger">{errorMessage(exercises.error)}</p>
        ) : exercises.data.length === 0 ? (
          <p className="text-sm text-muted">{t('sessions.libraryEmpty')}</p>
        ) : list.length === 0 ? (
          <p className="text-sm text-muted">{t('exercises.noResults')}</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {list.map((e) => {
              const { duration, players } = exerciseMeta(e)
              return (
                <li key={e.id} className="flex items-center gap-3 rounded-lg p-1.5 hover:bg-surface-2">
                  <span className="w-16 shrink-0 overflow-hidden rounded-md bg-surface-2">
                    {e.board ? <BoardPreview document={e.board} className="aspect-[3/2] w-full" /> : <span className="block aspect-[3/2]" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{e.title}</span>
                    <span className="block truncate text-xs text-muted">{[duration, players].filter(Boolean).join(' · ')}</span>
                  </span>
                  <button
                    type="button"
                    aria-label={`${t('sessions.add')}: ${e.title}`}
                    disabled={add.isPending}
                    onClick={() => add.mutate(e.id, { onSuccess: () => showToast(t('sessions.added', { name: e.title })) })}
                    className="inline-flex h-10 shrink-0 items-center gap-1 rounded-lg border border-border px-3 text-sm font-medium hover:bg-surface disabled:opacity-50"
                  >
                    <Plus className="size-4" aria-hidden="true" />
                    {t('sessions.add')}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </Dialog>
  )
}
