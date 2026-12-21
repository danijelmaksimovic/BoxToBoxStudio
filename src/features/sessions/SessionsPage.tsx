import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { CalendarDays, Copy, Plus, Search, Trash2 } from 'lucide-react'
import { t } from '@/i18n'
import { useAuth } from '@/app/auth/useAuth'
import { RequiresDatabase } from '@/app/auth/RequiresDatabase'
import { filterSessions, todayIso } from '@/domain/session/session'
import type { SessionSummary } from '@/domain/session/types'
import { errorMessage } from '@/features/legends/queries'
import { copyTitle } from '@/features/exercises/queries'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { ConfirmDialog } from '@/ui/ConfirmDialog'
import { EmptyState } from '@/ui/EmptyState'
import { Menu } from '@/ui/Menu'
import { PageHeader } from '@/ui/PageHeader'
import { Spinner } from '@/ui/Spinner'
import { formatSessionDate, sessionMeta } from './format'
import { useCreateSession, useDeleteSession, useDuplicateSession, useSessions } from './queries'

export function SessionsPage() {
  const { status } = useAuth()
  return (
    <>
      <PageHeader title={t('sessions.title')} subtitle={t('sessions.subtitle')} actions={status !== 'local' && <NewSessionButton />} />
      {status === 'local' ? <RequiresDatabase /> : <SessionList />}
    </>
  )
}

export function NewSessionButton() {
  const create = useCreateSession()
  const navigate = useNavigate()
  return (
    <Button
      disabled={create.isPending}
      onClick={() => create.mutate({ title: t('sessions.defaultTitle'), date: todayIso() }, { onSuccess: (id) => navigate(`/sessions/${id}`) })}
    >
      <Plus className="size-4" aria-hidden="true" />
      {t('sessions.newSession')}
    </Button>
  )
}

function SessionList() {
  const sessions = useSessions()
  const remove = useDeleteSession()
  const duplicate = useDuplicateSession()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [deleting, setDeleting] = useState<SessionSummary | null>(null)

  if (sessions.isPending) return <Spinner />
  if (sessions.isError)
    return (
      <Card>
        <EmptyState
          title={t('sessions.loadError')}
          description={errorMessage(sessions.error)}
          action={
            <Button variant="secondary" onClick={() => void sessions.refetch()}>
              {t('common.retry')}
            </Button>
          }
        />
      </Card>
    )
  if (sessions.data.length === 0)
    return (
      <Card>
        <EmptyState icon={<CalendarDays className="size-10" aria-hidden="true" />} title={t('sessions.empty')} action={<NewSessionButton />} />
      </Card>
    )

  const list = filterSessions(sessions.data, query)
  return (
    <>
      <label className="relative mb-4 block">
        <span className="sr-only">{t('common.search')}</span>
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
        <input
          type="search"
          value={query}
          placeholder={t('sessions.searchPlaceholder')}
          onChange={(e) => setQuery(e.target.value)}
          className="h-11 w-full rounded-lg border border-border bg-surface pr-3 pl-9 placeholder:text-muted"
        />
      </label>
      {list.length === 0 ? (
        <Card>
          <EmptyState title={t('sessions.noResults')} />
        </Card>
      ) : (
        <ul className="flex flex-col gap-2">
          {list.map((s) => (
            <li key={s.id}>
              <Card className="flex items-center gap-3 p-3">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
                  <CalendarDays className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <Link to={`/sessions/${s.id}`} className="block truncate font-semibold hover:underline">
                    {s.title}
                  </Link>
                  <p className="truncate text-sm text-muted">
                    {formatSessionDate(s.sessionDate)} · {sessionMeta(s)}
                  </p>
                </div>
                <Menu
                  label={`${t('common.actions')}: ${s.title}`}
                  items={[
                    {
                      label: t('sessions.duplicate'),
                      icon: <Copy className="size-4" />,
                      onSelect: () => duplicate.mutate({ id: s.id, title: copyTitle(s.title) }, { onSuccess: (id) => navigate(`/sessions/${id}`) }),
                    },
                    { label: t('sessions.deleteSession'), icon: <Trash2 className="size-4" />, danger: true, onSelect: () => setDeleting(s) },
                  ]}
                />
              </Card>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={deleting !== null}
        title={t('sessions.deleteSession')}
        confirmLabel={t('common.delete')}
        danger
        busy={remove.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSettled: () => setDeleting(null) })}
      >
        {deleting && t('sessions.deleteText', { name: deleting.title })}
      </ConfirmDialog>
    </>
  )
}
