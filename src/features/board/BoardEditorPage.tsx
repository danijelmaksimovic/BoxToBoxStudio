import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { AlertCircle, Check, Loader2, Trash2 } from 'lucide-react'
import { t } from '@/i18n'
import { cn } from '@/lib/cn'
import { defaultLegendPayload } from '@/domain/legend/defaultLegend'
import { payloadToDetail } from '@/domain/legend/local'
import type { BoardSummary } from '@/domain/board/types'
import type { LegendSummary } from '@/domain/legend/types'
import { getLegend } from '@/features/legends/api'
import { errorMessage, legendKeys, useLegends } from '@/features/legends/queries'
import { ConfirmDialog } from '@/ui/ConfirmDialog'
import { EmptyState } from '@/ui/EmptyState'
import { Spinner } from '@/ui/Spinner'
import { BoardEditor } from './editor/BoardEditor'
import { createEditorStore } from './editor/store'
import { useBoard, useDeleteBoard } from './queries'
import { useAutosave, type SaveState } from './useAutosave'
import { createBoardDocument, preferredOrientation } from '@/domain/board/document'

function SaveStatus({ state, onRetry }: { state: SaveState; onRetry: () => void }) {
  const label = { saved: t('board.saved'), pending: t('board.unsaved'), saving: t('board.saving'), error: t('board.saveError') }[state]
  const icon =
    state === 'saving' ? <Loader2 className="size-4 animate-spin" /> : state === 'error' ? <AlertCircle className="size-4" /> : state === 'saved' ? <Check className="size-4" /> : <span className="size-2 rounded-full bg-warning" />
  return (
    <button
      type="button"
      role="status"
      title={label}
      disabled={state !== 'error'}
      onClick={onRetry}
      className={cn('inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs', state === 'error' ? 'text-danger hover:bg-surface-2' : 'text-muted')}
    >
      {icon}
      <span className="hidden sm:inline">{label}</span>
    </button>
  )
}

function centered(content: ReactNode) {
  return <div className="flex min-h-dvh items-center justify-center p-6">{content}</div>
}

export function BoardEditorPage() {
  const { boardId = '' } = useParams()
  const board = useBoard(boardId)
  const legends = useLegends()
  if (board.isPending || legends.isPending) return centered(<Spinner />)
  if (board.isError)
    return centered(
      <EmptyState
        title={errorMessage(board.error)}
        action={
          <Link to="/board" className="text-accent underline">
            {t('board.back')}
          </Link>
        }
      />,
    )
  return <LoadedBoard key={board.data.id} board={board.data} legends={legends.data ?? []} />
}

function LoadedBoard({ board, legends }: { board: BoardSummary; legends: LegendSummary[] }) {
  const navigate = useNavigate()
  const [store] = useState(() => createEditorStore(board.document))
  const [title, setTitle] = useState(board.title)
  const fallbackLegend = legends.find((l) => l.isDefault)?.id ?? legends[0]?.id ?? null
  const [legendId, setLegendId] = useState<string | null>(board.legendId && legends.some((l) => l.id === board.legendId) ? board.legendId : fallbackLegend)
  const legend = useQuery({ queryKey: legendKeys.detail(legendId ?? ''), queryFn: () => getLegend(legendId!), enabled: legendId !== null })
  const { state, retry } = useAutosave(board.id, store, title, legendId, t('board.defaultTitle'))
  const [deleting, setDeleting] = useState(false)
  const remove = useDeleteBoard()

  return (
    <>
      <BoardEditor
        store={store}
        title={title}
        onTitleChange={setTitle}
        legend={legend.data ?? null}
        legends={legends}
        legendId={legendId}
        onLegendChange={setLegendId}
        status={<SaveStatus state={state} onRetry={() => void retry()} />}
        backTo="/board"
        menuItems={[{ label: t('board.deleteBoard'), icon: <Trash2 className="size-4" />, danger: true, onSelect: () => setDeleting(true) }]}
      />
      <ConfirmDialog
        open={deleting}
        title={t('board.deleteBoard')}
        confirmLabel={t('common.delete')}
        danger
        busy={remove.isPending}
        onClose={() => setDeleting(false)}
        onConfirm={() => remove.mutate(board.id, { onSuccess: () => navigate('/board'), onSettled: () => setDeleting(false) })}
      >
        {t('board.deleteText', { name: title })}
      </ConfirmDialog>
    </>
  )
}

/** A board that is never saved: works without a database (local preview mode) and for trying things out. */
export function ScratchBoardPage() {
  const legend = useMemo(() => payloadToDetail(defaultLegendPayload(), 'local'), [])
  const [store] = useState(() => createEditorStore(createBoardDocument('full', preferredOrientation())))
  return (
    <BoardEditor
      store={store}
      title={t('board.scratchTitle')}
      legend={legend}
      legendId={legend.id}
      backTo="/board"
      note={t('board.scratchNote')}
    />
  )
}
