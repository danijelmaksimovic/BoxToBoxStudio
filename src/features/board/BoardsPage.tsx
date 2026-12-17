import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { FlaskConical, Plus, Trash2 } from 'lucide-react'
import { LOCALE, t } from '@/i18n'
import { useAuth } from '@/app/auth/useAuth'
import { RequiresDatabase } from '@/app/auth/RequiresDatabase'
import { createBoardDocument, preferredOrientation } from '@/domain/board/document'
import type { BoardSummary } from '@/domain/board/types'
import { errorMessage, useLegends } from '@/features/legends/queries'
import { Button } from '@/ui/Button'
import { buttonClasses } from '@/ui/buttonClasses'
import { Card } from '@/ui/Card'
import { ConfirmDialog } from '@/ui/ConfirmDialog'
import { EmptyState } from '@/ui/EmptyState'
import { Menu } from '@/ui/Menu'
import { PageHeader } from '@/ui/PageHeader'
import { Spinner } from '@/ui/Spinner'
import { BoardPreview } from './editor/BoardCanvas'
import { useBoards, useCreateBoard, useDeleteBoard } from './queries'

const dateFormat = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

export function BoardsPage() {
  const { status } = useAuth()
  const scratch = (
    <Link to="/board/scratch" className={buttonClasses('secondary')}>
      <FlaskConical className="size-4" aria-hidden="true" />
      {t('board.scratch')}
    </Link>
  )
  if (status === 'local')
    return (
      <>
        <PageHeader title={t('board.title')} subtitle={t('board.subtitle')} actions={scratch} />
        <RequiresDatabase />
      </>
    )
  return (
    <>
      <PageHeader
        title={t('board.title')}
        subtitle={t('board.subtitle')}
        actions={
          <>
            {scratch}
            <NewBoardButton />
          </>
        }
      />
      <BoardList />
    </>
  )
}

function NewBoardButton() {
  const legends = useLegends()
  const create = useCreateBoard()
  const navigate = useNavigate()
  const legendId = legends.data?.find((l) => l.isDefault)?.id ?? legends.data?.[0]?.id ?? null
  return (
    <Button
      disabled={create.isPending || legends.isPending}
      onClick={() =>
        create.mutate({ title: t('board.defaultTitle'), legendId, document: createBoardDocument('full', preferredOrientation()) }, { onSuccess: (id) => navigate(`/board/${id}`) })
      }
    >
      <Plus className="size-4" aria-hidden="true" />
      {t('board.newBoard')}
    </Button>
  )
}

function BoardList() {
  const boards = useBoards()
  const remove = useDeleteBoard()
  const [deleting, setDeleting] = useState<BoardSummary | null>(null)

  if (boards.isPending) return <Spinner />
  if (boards.isError)
    return (
      <Card>
        <EmptyState
          title={t('board.loadError')}
          description={errorMessage(boards.error)}
          action={
            <Button variant="secondary" onClick={() => void boards.refetch()}>
              {t('common.retry')}
            </Button>
          }
        />
      </Card>
    )
  if (boards.data.length === 0)
    return (
      <Card>
        <EmptyState title={t('board.empty')} action={<NewBoardButton />} />
      </Card>
    )

  return (
    <>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {boards.data.map((board) => (
          <li key={board.id}>
            <Card className="overflow-hidden">
              <Link to={`/board/${board.id}`} className="block bg-surface-2" tabIndex={-1} aria-hidden="true">
                <BoardPreview document={board.document} className="aspect-[3/2] w-full" />
              </Link>
              <div className="flex items-center gap-2 p-3">
                <div className="min-w-0 flex-1">
                  <Link to={`/board/${board.id}`} className="block truncate font-semibold hover:underline">
                    {board.title}
                  </Link>
                  <p className="text-xs text-muted">{t('board.updatedAt', { date: dateFormat.format(new Date(board.updatedAt)) })}</p>
                </div>
                <Menu
                  label={`${t('common.actions')}: ${board.title}`}
                  items={[{ label: t('board.deleteBoard'), icon: <Trash2 className="size-4" />, danger: true, onSelect: () => setDeleting(board) }]}
                />
              </div>
            </Card>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={deleting !== null}
        title={t('board.deleteBoard')}
        confirmLabel={t('common.delete')}
        danger
        busy={remove.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSettled: () => setDeleting(null) })}
      >
        {deleting && t('board.deleteText', { name: deleting.title })}
      </ConfirmDialog>
    </>
  )
}
