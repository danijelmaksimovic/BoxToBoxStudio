import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { ArrowLeft, BookPlus, Copy, ExternalLink, Library, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { t } from '@/i18n'
import { createBoardDocument, preferredOrientation } from '@/domain/board/document'
import { AGE_GROUPS } from '@/domain/exercise/types'
import { sessionFieldErrors, sessionFieldsSchema } from '@/domain/session/schemas'
import { sourceState, totalMinutes } from '@/domain/session/session'
import type { SessionDetail, SessionFields, SessionItem } from '@/domain/session/types'
import { BoardPreview } from '@/features/board/editor/BoardCanvas'
import { SaveStatus } from '@/features/board/SaveStatus'
import { NumberField } from '@/features/exercises/ExerciseForm'
import { copyTitle, useCreateExercise, useExerciseCategories } from '@/features/exercises/queries'
import { errorMessage, useLegends } from '@/features/legends/queries'
import { useValueAutosave } from '@/lib/useValueAutosave'
import { cn } from '@/lib/cn'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { ConfirmDialog } from '@/ui/ConfirmDialog'
import { Dialog } from '@/ui/Dialog'
import { EmptyState } from '@/ui/EmptyState'
import { Field } from '@/ui/Field'
import { TextArea } from '@/ui/form'
import { Menu } from '@/ui/Menu'
import { SortableList } from '@/ui/SortableList'
import { Spinner } from '@/ui/Spinner'
import { useSessionExport } from '@/features/export/useExportMenu'
import { AddExerciseDialog } from './AddExerciseDialog'
import { saveSessionFields } from './api'
import { formatDay } from './format'
import { useDeleteSession, useDuplicateSession, useSession, useSessionItemActions } from './queries'

export function SessionPage() {
  const { sessionId = '' } = useParams()
  const session = useSession(sessionId)
  if (session.isPending) return <Spinner />
  if (session.isError)
    return (
      <Card>
        <EmptyState
          title={errorMessage(session.error)}
          action={
            <Link to="/sessions" className="text-accent underline">
              {t('sessions.back')}
            </Link>
          }
        />
      </Card>
    )
  return <LoadedSession key={session.data.id} session={session.data} />
}

const isValid = (f: SessionFields) => sessionFieldsSchema.safeParse(f).success

function LoadedSession({ session }: { session: SessionDetail }) {
  const navigate = useNavigate()
  const [fields, setFields] = useState(session.fields)
  const errors = useMemo(() => sessionFieldErrors(fields), [fields])
  const set = (patch: Partial<SessionFields>) => setFields((f) => ({ ...f, ...patch }))
  const save = useCallback((f: SessionFields) => saveSessionFields(session.id, f), [session.id])
  const { state, retry } = useValueAutosave(fields, save, isValid)
  const duplicate = useDuplicateSession()
  const live = useSession(session.id).data ?? session
  const categoryList = useExerciseCategories()
  const exportMenu = useSessionExport(
    () => ({ ...live, fields }),
    (id) => (id ? (categoryList.data?.find((c) => c.id === id)?.name ?? null) : null),
  )
  const remove = useDeleteSession()
  const [deleting, setDeleting] = useState(false)
  const err = (key: keyof SessionFields) => (errors[key] ? t(errors[key]) : undefined)

  return (
    <>
      <Link to="/sessions" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-text">
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t('sessions.back')}
      </Link>
      <div className="mb-6 flex items-center gap-2">
        <input
          aria-label={t('sessions.titleLabel')}
          value={fields.title}
          maxLength={120}
          onChange={(e) => set({ title: e.target.value })}
          className={cn(
            'h-12 min-w-0 flex-1 rounded-lg border bg-transparent px-2 text-2xl font-bold hover:border-border focus:border-border',
            errors.title ? 'border-danger' : 'border-transparent',
          )}
        />
        <SaveStatus state={state} onRetry={() => void retry()} />
        <Menu
          label={t('common.actions')}
          items={[
            {
              label: t('sessions.duplicate'),
              icon: <Copy className="size-4" />,
              onSelect: async () => {
                await retry()
                duplicate.mutate({ id: session.id, title: copyTitle(fields.title) }, { onSuccess: (id) => navigate(`/sessions/${id}`) })
              },
            },
            ...exportMenu.items,
            { label: t('sessions.deleteSession'), icon: <Trash2 className="size-4" />, danger: true, onSelect: () => setDeleting(true) },
          ]}
        />
        {exportMenu.dialog}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Card className="flex flex-col gap-4 self-start p-4">
          <h2 className="font-semibold">{t('sessions.details')}</h2>
          <div className="grid grid-cols-2 gap-4">
            <Field label={t('sessions.fields.date')} type="date" value={fields.sessionDate ?? ''} error={err('sessionDate')} onChange={(e) => set({ sessionDate: e.target.value || null })} />
            <NumberField label={t('sessions.fields.playerCount')} min={1} max={60} value={fields.playerCount} error={err('playerCount')} onChange={(playerCount) => set({ playerCount })} />
          </div>
          <Field label={t('sessions.fields.ageGroup')} list="session-age-groups" maxLength={30} value={fields.ageGroup} error={err('ageGroup')} onChange={(e) => set({ ageGroup: e.target.value })} />
          <datalist id="session-age-groups">
            {AGE_GROUPS.map((a) => (
              <option key={a} value={a} />
            ))}
          </datalist>
          <TextArea label={t('sessions.fields.objective')} maxLength={2000} value={fields.objective} error={err('objective')} onChange={(e) => set({ objective: e.target.value })} className="field-sizing-content max-h-80" />
          <TextArea label={t('sessions.fields.notes')} maxLength={5000} value={fields.notes} error={err('notes')} onChange={(e) => set({ notes: e.target.value })} className="field-sizing-content max-h-80" />
        </Card>
        <ItemsSection session={session} onBeforeLeave={retry} />
      </div>

      <ConfirmDialog
        open={deleting}
        title={t('sessions.deleteSession')}
        confirmLabel={t('common.delete')}
        danger
        busy={remove.isPending}
        onClose={() => setDeleting(false)}
        onConfirm={() => remove.mutate(session.id, { onSuccess: () => navigate('/sessions'), onSettled: () => setDeleting(false) })}
      >
        {t('sessions.deleteText', { name: fields.title })}
      </ConfirmDialog>
    </>
  )
}

/** The exercises of a session: ordered copies with their own duration and notes. */
function ItemsSection({ session, onBeforeLeave }: { session: SessionDetail; onBeforeLeave: () => Promise<void> }) {
  const navigate = useNavigate()
  const live = useSession(session.id).data ?? session
  const items = live.items
  const actions = useSessionItemActions(session.id)
  const categories = useExerciseCategories()
  const legends = useLegends()
  const createExercise = useCreateExercise()
  const categoryName = useMemo(() => new Map((categories.data ?? []).map((c) => [c.id, c.name])), [categories.data])
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<SessionItem | null>(null)
  const [refreshing, setRefreshing] = useState<SessionItem | null>(null)
  const [saving, setSaving] = useState<SessionItem | null>(null)

  // back from creating a new exercise in the library: copy its current version into the session
  const [params, setParams] = useSearchParams()
  const syncId = params.get('sync')
  const synced = useRef<string | null>(null)
  useEffect(() => {
    if (!syncId || synced.current === syncId) return
    synced.current = syncId
    setParams({}, { replace: true })
    const item = items.find((i) => i.id === syncId)
    if (item?.sourceExerciseId) actions.refreshFromLibrary.mutate(item)
  }, [syncId, items, setParams, actions.refreshFromLibrary])

  const newExercise = () => {
    const legendId = legends.data?.find((l) => l.isDefault)?.id ?? legends.data?.[0]?.id ?? null
    createExercise.mutate(
      { title: t('exercises.defaultTitle'), categoryId: null, legendId, document: createBoardDocument('full', preferredOrientation()) },
      {
        onSuccess: (exerciseId) =>
          actions.add.mutate(exerciseId, {
            onSuccess: async (itemId) => {
              await onBeforeLeave()
              navigate(`/exercises/${exerciseId}?back=${encodeURIComponent(`/sessions/${session.id}?sync=${itemId}`)}`)
            },
          }),
      },
    )
  }

  const open = async (item: SessionItem) => {
    await onBeforeLeave()
    navigate(`/sessions/${session.id}/items/${item.id}`)
  }

  return (
    <section aria-labelledby="session-exercises" className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="mr-auto">
          <h2 id="session-exercises" className="font-semibold">
            {t('sessions.exercisesTitle')}
          </h2>
          <p role="status" className="text-sm text-muted">
            {t('sessions.itemCount', { count: items.length })} · {t('sessions.total', { minutes: t('count.minutes', { count: totalMinutes(items) }) })}
          </p>
        </div>
        <Button variant="secondary" onClick={newExercise} disabled={createExercise.isPending || actions.add.isPending}>
          <BookPlus className="size-4" aria-hidden="true" />
          {t('sessions.newExercise')}
        </Button>
        <Button onClick={() => setAdding(true)}>
          <Plus className="size-4" aria-hidden="true" />
          {t('sessions.addExercise')}
        </Button>
      </div>

      {items.length === 0 ? (
        <Card>
          <EmptyState icon={<Library className="size-8" aria-hidden="true" />} title={t('sessions.noExercises')} />
        </Card>
      ) : (
        <SortableList
          items={items}
          handleLabel={t('sessions.dragHandle')}
          onReorder={(next) => actions.reorder.mutate(next)}
          className="flex flex-col gap-2"
          renderItem={(item, handle) => (
            <ItemRow
              item={item}
              index={items.indexOf(item)}
              handle={handle}
              categoryName={item.snapshot.fields.categoryId ? categoryName.get(item.snapshot.fields.categoryId) : undefined}
              onOpen={() => void open(item)}
              onUpdate={(patch) => actions.update.mutate({ id: item.id, ...patch })}
              onRefresh={() => setRefreshing(item)}
              onSave={() => setSaving(item)}
              onRemove={() => setRemoving(item)}
            />
          )}
        />
      )}

      <AddExerciseDialog sessionId={session.id} open={adding} onClose={() => setAdding(false)} />
      <ConfirmDialog
        open={removing !== null}
        title={t('sessions.item.remove')}
        confirmLabel={t('sessions.item.remove')}
        danger
        busy={actions.remove.isPending}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && actions.remove.mutate(removing.id, { onSettled: () => setRemoving(null) })}
      >
        {removing && t('sessions.item.removeText', { name: removing.snapshot.fields.title })}
      </ConfirmDialog>
      <ConfirmDialog
        open={refreshing !== null}
        title={t('sessions.item.refresh')}
        confirmLabel={t('sessions.item.refresh')}
        busy={actions.refreshFromLibrary.isPending}
        onClose={() => setRefreshing(null)}
        onConfirm={() => refreshing && actions.refreshFromLibrary.mutate(refreshing, { onSettled: () => setRefreshing(null) })}
      >
        {refreshing && t('sessions.item.refreshText', { name: refreshing.snapshot.fields.title })}
      </ConfirmDialog>
      <SaveToLibraryDialog
        item={saving}
        busy={actions.saveToLibrary.isPending}
        onClose={() => setSaving(null)}
        onSave={(mode) => saving && actions.saveToLibrary.mutate({ item: saving, mode }, { onSettled: () => setSaving(null) })}
      />
    </section>
  )
}

export function SaveToLibraryDialog({
  item,
  busy,
  onClose,
  onSave,
}: {
  item: SessionItem | null
  busy: boolean
  onClose: () => void
  onSave: (mode: 'original' | 'new') => void
}) {
  const state = item ? sourceState(item) : 'none'
  const hasOriginal = state === 'current' || state === 'changed'
  return (
    <Dialog
      open={item !== null}
      onClose={onClose}
      title={t('sessions.item.saveToLibrary')}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button variant={hasOriginal ? 'secondary' : 'primary'} disabled={busy} onClick={() => onSave('new')}>
            {t('sessions.item.saveAsNew')}
          </Button>
          {hasOriginal && (
            <Button disabled={busy} onClick={() => onSave('original')}>
              {t('sessions.item.saveOriginal')}
            </Button>
          )}
        </>
      }
    >
      {item && t('sessions.item.saveToLibraryText', { name: item.snapshot.fields.title })}
    </Dialog>
  )
}

function SourceBadge({ item }: { item: SessionItem }) {
  const state = sourceState(item)
  if (state === 'none') return <span>{t('sessions.item.ownCopy')}</span>
  if (state === 'deleted') return <span className="rounded-full bg-danger/10 px-2 py-0.5 text-danger">{t('sessions.item.sourceDeleted')}</span>
  return (
    <>
      <span>{t('sessions.item.version', { date: formatDay(item.snapshotTakenAt) })}</span>
      {state === 'changed' && <span className="rounded-full bg-warning/15 px-2 py-0.5 text-text">{t('sessions.item.sourceChanged')}</span>}
    </>
  )
}

function ItemRow({
  item,
  index,
  handle,
  categoryName,
  onOpen,
  onUpdate,
  onRefresh,
  onSave,
  onRemove,
}: {
  item: SessionItem
  index: number
  handle: ReactNode
  categoryName?: string
  onOpen: () => void
  onUpdate: (patch: { durationMin?: number | null; sessionNotes?: string }) => void
  onRefresh: () => void
  onSave: () => void
  onRemove: () => void
}) {
  const [duration, setDuration] = useState(item.durationMin)
  const [notes, setNotes] = useState(item.sessionNotes)
  const state = sourceState(item)
  const title = item.snapshot.fields.title
  const durationValid = duration === null || (Number.isInteger(duration) && duration >= 1 && duration <= 300)

  return (
    <div className="flex items-start gap-2 rounded-xl border border-border bg-surface p-2 sm:gap-3 sm:p-3">
      <div className="flex flex-col items-center gap-1">
        {handle}
        <span className="text-xs font-semibold text-muted">{index + 1}.</span>
      </div>
      <button type="button" onClick={onOpen} tabIndex={-1} aria-hidden="true" className="hidden w-24 shrink-0 overflow-hidden rounded-md bg-surface-2 sm:block">
        <BoardPreview document={item.snapshot.document} className="aspect-[3/2] w-full" />
      </button>
      <div className="min-w-0 flex-1">
        <button type="button" onClick={onOpen} className="block max-w-full truncate text-left font-semibold hover:underline">
          {title}
        </button>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
          {categoryName && <span className="rounded-full bg-accent-soft px-2 py-0.5 font-medium text-accent">{categoryName}</span>}
          <SourceBadge item={item} />
          {state === 'changed' && (
            <button type="button" onClick={onRefresh} className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
              <RefreshCw className="size-3.5" aria-hidden="true" />
              {t('sessions.item.refresh')}
            </button>
          )}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <label className="flex items-center gap-1.5 text-xs text-muted">
            {t('sessions.item.duration')}
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={300}
              value={duration ?? ''}
              aria-invalid={durationValid ? undefined : true}
              onChange={(e) => setDuration(e.target.value === '' ? null : Number(e.target.value))}
              onBlur={() => durationValid && duration !== item.durationMin && onUpdate({ durationMin: duration })}
              className={cn('h-10 w-20 rounded-lg border bg-surface px-2 text-sm text-text', durationValid ? 'border-border' : 'border-danger')}
            />
          </label>
          <input
            aria-label={t('sessions.item.notes')}
            placeholder={t('sessions.item.notes')}
            value={notes}
            maxLength={2000}
            onChange={(e) => setNotes(e.target.value)}
            onBlur={() => notes !== item.sessionNotes && onUpdate({ sessionNotes: notes })}
            className="h-10 min-w-0 flex-1 basis-40 rounded-lg border border-border bg-surface px-2 text-sm placeholder:text-muted"
          />
        </div>
      </div>
      <Menu
        label={`${t('common.actions')}: ${title}`}
        items={[
          { label: t('sessions.item.open'), icon: <ExternalLink className="size-4" />, onSelect: onOpen },
          ...(state === 'current' || state === 'changed' ? [{ label: t('sessions.item.refresh'), icon: <RefreshCw className="size-4" />, onSelect: onRefresh }] : []),
          { label: t('sessions.item.saveToLibrary'), icon: <BookPlus className="size-4" />, onSelect: onSave },
          { label: t('sessions.item.remove'), icon: <Trash2 className="size-4" />, danger: true, onSelect: onRemove },
        ]}
      />
    </div>
  )
}
