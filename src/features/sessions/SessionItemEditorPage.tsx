import { useCallback, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { BookPlus, RefreshCw } from 'lucide-react'
import { t } from '@/i18n'
import { exerciseFieldsSchema } from '@/domain/exercise/schemas'
import type { ExerciseCategory } from '@/domain/exercise/types'
import type { LegendSummary } from '@/domain/legend/types'
import { createSnapshot, sourceState } from '@/domain/session/session'
import type { SessionItem } from '@/domain/session/types'
import { BoardEditor } from '@/features/board/editor/BoardEditor'
import { createEditorStore } from '@/features/board/editor/store'
import { SaveStatus } from '@/features/board/SaveStatus'
import { useAutosave, type SaveFn } from '@/features/board/useAutosave'
import { exercisePanels, useExerciseForm, type ExerciseFormData } from '@/features/exercises/exerciseEditing'
import { useExerciseCategories } from '@/features/exercises/queries'
import { getLegend } from '@/features/legends/api'
import { errorMessage, legendKeys, useLegends } from '@/features/legends/queries'
import { ConfirmDialog } from '@/ui/ConfirmDialog'
import { EmptyState } from '@/ui/EmptyState'
import { Spinner } from '@/ui/Spinner'
import { saveItemSnapshot } from './api'
import { useSession, useSessionItemActions } from './queries'
import { SaveToLibraryDialog } from './SessionPage'

const centered = (content: ReactNode) => <div className="flex min-h-dvh items-center justify-center p-6">{content}</div>

/** Edits the copy of an exercise inside one session (board + form); the library is changed only on request. */
export function SessionItemEditorPage() {
  const { sessionId = '', itemId = '' } = useParams()
  const session = useSession(sessionId)
  const legends = useLegends()
  const categories = useExerciseCategories()
  if (session.isPending || legends.isPending || categories.isPending) return centered(<Spinner />)
  const item = session.data?.items.find((i) => i.id === itemId)
  if (!item)
    return centered(
      <EmptyState
        title={session.isError ? errorMessage(session.error) : t('errors.notFound')}
        action={
          <Link to={`/sessions/${sessionId}`} className="text-accent underline">
            {t('sessions.item.backToSession')}
          </Link>
        }
      />,
    )
  // a refresh from the library replaces the copy: start the editor again from it
  return (
    <LoadedItem
      key={`${item.id}-${item.snapshotTakenAt}`}
      sessionId={sessionId}
      item={item}
      legends={legends.data ?? []}
      categories={categories.data ?? []}
    />
  )
}

function LoadedItem({ sessionId, item, legends, categories }: { sessionId: string; item: SessionItem; legends: LegendSummary[]; categories: ExerciseCategory[] }) {
  const [store] = useState(() => createEditorStore(item.snapshot.document))
  const fallbackLegend = legends.find((l) => l.isDefault)?.id ?? legends[0]?.id ?? null
  const form = useExerciseForm(() => ({
    fields: item.snapshot.fields,
    legendId: item.snapshot.legendId && legends.some((l) => l.id === item.snapshot.legendId) ? item.snapshot.legendId : fallbackLegend,
  }))
  const { data, setData, onChange } = form
  const legend = useQuery({ queryKey: legendKeys.detail(data.legendId ?? ''), queryFn: () => getLegend(data.legendId!), enabled: data.legendId !== null })

  // one JSON copy: an invalid form keeps its last valid values, the board is always saved
  const save = useCallback<SaveFn<ExerciseFormData>>(
    async ({ doc, data: next }, prev) => {
      const valid = exerciseFieldsSchema.safeParse(next.fields).success
      await saveItemSnapshot(item.id, createSnapshot(valid ? next.fields : prev.data.fields, next.legendId, doc))
      return valid ? next : { fields: prev.data.fields, legendId: next.legendId }
    },
    [item.id],
  )
  const { state, retry } = useAutosave(store, data, save)
  const actions = useSessionItemActions(sessionId)
  const [refreshing, setRefreshing] = useState(false)
  const [saving, setSaving] = useState<SessionItem | null>(null)
  const source = sourceState(item)

  // library actions work on the saved copy, so pending edits are saved first
  const current = (): SessionItem => ({ ...item, snapshot: createSnapshot(data.fields, data.legendId, store.getState().doc) })

  return (
    <>
      <BoardEditor
        store={store}
        title={data.fields.title}
        onTitleChange={(title) => onChange({ title })}
        titleLabel={t('exercises.titleLabel')}
        legend={legend.data ?? null}
        legends={legends}
        legendId={data.legendId}
        onLegendChange={(id) => setData((d) => ({ ...d, legendId: id }))}
        status={<SaveStatus state={state} onRetry={() => void retry()} />}
        backTo={`/sessions/${sessionId}`}
        note={t('sessions.item.note')}
        panels={exercisePanels(form, categories, null)}
        menuItems={[
          {
            label: t('sessions.item.saveToLibrary'),
            icon: <BookPlus className="size-4" />,
            onSelect: async () => {
              await retry()
              setSaving(current())
            },
          },
          ...(source === 'current' || source === 'changed'
            ? [{ label: t('sessions.item.refresh'), icon: <RefreshCw className="size-4" />, onSelect: () => setRefreshing(true) }]
            : []),
        ]}
      />
      <ConfirmDialog
        open={refreshing}
        title={t('sessions.item.refresh')}
        confirmLabel={t('sessions.item.refresh')}
        busy={actions.refreshFromLibrary.isPending}
        onClose={() => setRefreshing(false)}
        onConfirm={() => actions.refreshFromLibrary.mutate(item, { onSettled: () => setRefreshing(false) })}
      >
        {t('sessions.item.refreshText', { name: data.fields.title })}
      </ConfirmDialog>
      <SaveToLibraryDialog
        item={saving}
        busy={actions.saveToLibrary.isPending}
        onClose={() => setSaving(null)}
        onSave={(mode) => saving && actions.saveToLibrary.mutate({ item: saving, mode }, { onSettled: () => setSaving(null) })}
      />
    </>
  )
}
