import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { Copy, Trash2 } from 'lucide-react'
import { t } from '@/i18n'
import { createBoardDocument, preferredOrientation } from '@/domain/board/document'
import { exerciseFieldErrors, exerciseFieldsSchema } from '@/domain/exercise/schemas'
import { SYSTEM_CATEGORIES, emptyExerciseFields, type ExerciseCategory, type ExerciseDetail, type ExerciseFields } from '@/domain/exercise/types'
import { defaultLegendPayload } from '@/domain/legend/defaultLegend'
import { payloadToDetail } from '@/domain/legend/local'
import type { LegendSummary } from '@/domain/legend/types'
import { saveBoard } from '@/features/board/api'
import { BoardEditor, type EditorPanel } from '@/features/board/editor/BoardEditor'
import { createEditorStore } from '@/features/board/editor/store'
import { SaveStatus } from '@/features/board/SaveStatus'
import { useAutosave, type SaveFn } from '@/features/board/useAutosave'
import { getLegend } from '@/features/legends/api'
import { errorMessage, legendKeys, useLegends } from '@/features/legends/queries'
import { ConfirmDialog } from '@/ui/ConfirmDialog'
import { EmptyState } from '@/ui/EmptyState'
import { Spinner } from '@/ui/Spinner'
import { saveExerciseFields } from './api'
import { AttachmentsPanel } from './AttachmentsPanel'
import { DescriptionPanel, OrganizationPanel } from './ExerciseForm'
import { useDeleteExercise, useDuplicateExercise, useExercise, useExerciseCategories } from './queries'

const centered = (content: ReactNode) => <div className="flex min-h-dvh items-center justify-center p-6">{content}</div>

export function ExerciseEditorPage() {
  const { exerciseId = '' } = useParams()
  const exercise = useExercise(exerciseId)
  const legends = useLegends()
  const categories = useExerciseCategories()
  if (exercise.isPending || legends.isPending || categories.isPending) return centered(<Spinner />)
  if (exercise.isError)
    return centered(
      <EmptyState
        title={errorMessage(exercise.error)}
        action={
          <Link to="/exercises" className="text-accent underline">
            {t('exercises.back')}
          </Link>
        }
      />,
    )
  return <LoadedExercise key={exercise.data.id} exercise={exercise.data} legends={legends.data ?? []} categories={categories.data ?? []} />
}

type Data = { fields: ExerciseFields; legendId: string | null }

/** Form state with live validation, shared by saved and scratch exercises. */
function useExerciseForm(initial: () => Data) {
  const [data, setData] = useState<Data>(initial)
  const errors = useMemo(() => exerciseFieldErrors(data.fields), [data.fields])
  const onChange = useCallback((patch: Partial<ExerciseFields>) => setData((d) => ({ ...d, fields: { ...d.fields, ...patch } })), [])
  return { data, setData, errors, onChange }
}

function exercisePanels(form: ReturnType<typeof useExerciseForm>, categories: ExerciseCategory[], attachments: ReactNode): EditorPanel[] {
  const props = { fields: form.data.fields, errors: form.errors, onChange: form.onChange }
  return [
    { id: 'description', label: t('exercises.tabs.description'), content: <DescriptionPanel {...props} categories={categories} /> },
    { id: 'organization', label: t('exercises.tabs.organization'), content: <OrganizationPanel {...props} /> },
    { id: 'attachments', label: t('exercises.tabs.attachments'), content: attachments },
  ]
}

function LoadedExercise({ exercise, legends, categories }: { exercise: ExerciseDetail; legends: LegendSummary[]; categories: ExerciseCategory[] }) {
  const navigate = useNavigate()
  const [store] = useState(() => createEditorStore(exercise.board.document))
  const fallbackLegend = legends.find((l) => l.isDefault)?.id ?? legends[0]?.id ?? null
  const form = useExerciseForm(() => ({
    fields: exercise.fields,
    legendId: exercise.board.legendId && legends.some((l) => l.id === exercise.board.legendId) ? exercise.board.legendId : fallbackLegend,
  }))
  const { data, setData, onChange } = form
  const { fields, legendId } = data
  const legend = useQuery({ queryKey: legendKeys.detail(legendId ?? ''), queryFn: () => getLegend(legendId!), enabled: legendId !== null })

  // the board is saved even while the form has an error; the form waits until it is valid
  const save = useCallback<SaveFn<Data>>(
    async ({ doc, data: next }, prev) => {
      const valid = exerciseFieldsSchema.safeParse(next.fields).success
      const title = (valid ? next.fields : prev.data.fields).title.trim() || t('exercises.defaultTitle')
      if (doc !== prev.doc || next.legendId !== prev.data.legendId || title !== prev.data.fields.title.trim())
        await saveBoard(exercise.board.id, { title, legendId: next.legendId, document: doc })
      if (!valid) return { fields: prev.data.fields, legendId: next.legendId }
      if (next.fields !== prev.data.fields) await saveExerciseFields(exercise.id, next.fields)
      return next
    },
    [exercise.id, exercise.board.id],
  )
  const { state, retry } = useAutosave(store, data, save)

  const duplicate = useDuplicateExercise()
  const remove = useDeleteExercise()
  const [deleting, setDeleting] = useState(false)

  const panels = exercisePanels(form, categories, <AttachmentsPanel exerciseId={exercise.id} />)

  return (
    <>
      <BoardEditor
        store={store}
        title={fields.title}
        onTitleChange={(title) => onChange({ title })}
        titleLabel={t('exercises.titleLabel')}
        legend={legend.data ?? null}
        legends={legends}
        legendId={legendId}
        onLegendChange={(id) => setData((d) => ({ ...d, legendId: id }))}
        status={<SaveStatus state={state} onRetry={() => void retry()} />}
        backTo="/exercises"
        panels={panels}
        menuItems={[
          {
            label: t('exercises.duplicate'),
            icon: <Copy className="size-4" />,
            onSelect: async () => {
              await retry()
              duplicate.mutate(exercise.id, { onSuccess: ({ id }) => navigate(`/exercises/${id}`) })
            },
          },
          { label: t('exercises.deleteExercise'), icon: <Trash2 className="size-4" />, danger: true, onSelect: () => setDeleting(true) },
        ]}
      />
      <ConfirmDialog
        open={deleting}
        title={t('exercises.deleteExercise')}
        confirmLabel={t('common.delete')}
        danger
        busy={remove.isPending}
        onClose={() => setDeleting(false)}
        onConfirm={() => remove.mutate(exercise.id, { onSuccess: () => navigate('/exercises'), onSettled: () => setDeleting(false) })}
      >
        {t('exercises.deleteText', { name: fields.title })}
      </ConfirmDialog>
    </>
  )
}

/** An exercise that is never saved: works without a database (local preview mode) and for trying things out. */
export function ScratchExercisePage() {
  const legend = useMemo(() => payloadToDetail(defaultLegendPayload(), 'local'), [])
  const categories = useMemo(() => SYSTEM_CATEGORIES.map(([key, name], i) => ({ id: `local-${key}`, name, systemKey: key, sortOrder: i })), [])
  const [store] = useState(() => createEditorStore(createBoardDocument('full', preferredOrientation())))
  const form = useExerciseForm(() => ({ fields: emptyExerciseFields(t('exercises.scratchTitle')), legendId: legend.id }))
  return (
    <BoardEditor
      store={store}
      title={form.data.fields.title}
      onTitleChange={(title) => form.onChange({ title })}
      titleLabel={t('exercises.titleLabel')}
      legend={legend}
      legendId={legend.id}
      backTo="/exercises"
      note={t('exercises.scratchNote')}
      panels={exercisePanels(form, categories, <p className="text-sm text-muted">{t('exercises.attachments.needsDatabase')}</p>)}
    />
  )
}
