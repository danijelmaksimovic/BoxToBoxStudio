import { Link } from 'react-router'
import { BookOpen, CalendarDays, CalendarPlus, Layers, PlusSquare, Shapes } from 'lucide-react'
import { t, type MessageKey } from '@/i18n'
import { useAuth } from '@/app/auth/useAuth'
import type { BoardDocument } from '@/domain/board/types'
import { BoardPreview } from '@/features/board/editor/BoardCanvas'
import { useBoards } from '@/features/board/queries'
import { exerciseMeta } from '@/features/exercises/meta'
import { useExercises } from '@/features/exercises/queries'
import { filterSessions } from '@/domain/session/session'
import { formatSessionDate, sessionMeta } from '@/features/sessions/format'
import { useSessions } from '@/features/sessions/queries'
import { Spinner } from '@/ui/Spinner'
import { Card } from '@/ui/Card'
import { EmptyState } from '@/ui/EmptyState'
import { PageHeader } from '@/ui/PageHeader'

const QUICK_ACTIONS: { to: string; label: MessageKey; icon: typeof Layers; primary?: boolean }[] = [
  { to: '/sessions', label: 'dashboard.newSession', icon: CalendarPlus, primary: true },
  { to: '/exercises', label: 'dashboard.newExercise', icon: PlusSquare, primary: true },
  { to: '/board', label: 'dashboard.openBoard', icon: Layers },
  { to: '/exercises', label: 'dashboard.openLibrary', icon: BookOpen },
  { to: '/legends', label: 'dashboard.manageLegends', icon: Shapes },
]

/** board: preview of the board; undefined = no preview column (sessions) */
type RecentItem = { id: string; to: string; title: string; detail: string; board?: BoardDocument | null }

function RecentCard({ title, empty, icon: Icon, items, pending }: { title: MessageKey; empty: MessageKey; icon: typeof Layers; items?: RecentItem[]; pending?: boolean }) {
  return (
    <Card className="flex flex-col">
      <h2 className="border-b border-border px-4 py-3 font-semibold">{t(title)}</h2>
      {pending ? (
        <div className="p-6">
          <Spinner />
        </div>
      ) : items?.length ? (
        <ul className="flex flex-col p-2">
          {items.map((item) => (
            <li key={item.id}>
              <Link to={item.to} className="flex items-center gap-3 rounded-lg p-2 hover:bg-surface-2">
                {item.board !== undefined && (
                  <span className="w-16 shrink-0 overflow-hidden rounded-md bg-surface-2">
                    {item.board ? <BoardPreview document={item.board} className="aspect-[3/2] w-full" /> : <span className="block aspect-[3/2]" />}
                  </span>
                )}
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{item.title}</span>
                  {item.detail && <span className="block truncate text-xs text-muted">{item.detail}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={<Icon className="size-8" aria-hidden="true" />} title={t(empty)} />
      )}
    </Card>
  )
}

const RECENT_COUNT = 5

function RecentFromDatabase() {
  const sessions = useSessions()
  const exercises = useExercises()
  const boards = useBoards()
  const newest = [...(exercises.data ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, RECENT_COUNT)
  return (
    <>
      <RecentCard
        title="dashboard.recentSessions"
        empty="dashboard.emptySessions"
        icon={CalendarDays}
        pending={sessions.isPending}
        items={filterSessions(sessions.data ?? [], '')
          .slice(0, RECENT_COUNT)
          .map((s) => ({ id: s.id, to: `/sessions/${s.id}`, title: s.title, detail: `${formatSessionDate(s.sessionDate)} · ${sessionMeta(s)}` }))}
      />
      <RecentCard
        title="dashboard.recentExercises"
        empty="dashboard.emptyExercises"
        icon={BookOpen}
        pending={exercises.isPending}
        items={newest.map((e) => {
          const { duration, players } = exerciseMeta(e)
          return { id: e.id, to: `/exercises/${e.id}`, title: e.title, detail: [duration, players].filter(Boolean).join(' · '), board: e.board }
        })}
      />
      <RecentCard
        title="dashboard.recentBoards"
        empty="dashboard.emptyBoards"
        icon={Layers}
        pending={boards.isPending}
        items={(boards.data ?? []).slice(0, RECENT_COUNT).map((b) => ({ id: b.id, to: `/board/${b.id}`, title: b.title, detail: '', board: b.document }))}
      />
    </>
  )
}

const STEPS: MessageKey[] = ['dashboard.stepLegend', 'dashboard.stepExercise', 'dashboard.stepSession']

export function DashboardPage() {
  const { status } = useAuth()
  return (
    <>
      <PageHeader title={t('dashboard.title')} subtitle={t('dashboard.subtitle')} />

      <section aria-labelledby="quick-actions" className="mb-8">
        <h2 id="quick-actions" className="sr-only">
          {t('dashboard.quickActions')}
        </h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {QUICK_ACTIONS.map(({ to, label, icon: Icon, primary }) => (
            <li key={label}>
              <Link
                to={to}
                className={
                  primary
                    ? 'flex h-full min-h-24 flex-col justify-between gap-3 rounded-xl bg-accent p-4 font-semibold text-accent-fg transition-colors hover:bg-accent-hover'
                    : 'flex h-full min-h-24 flex-col justify-between gap-3 rounded-xl border border-border bg-surface p-4 font-semibold transition-colors hover:bg-surface-2'
                }
              >
                <Icon className="size-6" aria-hidden="true" />
                <span className="text-sm leading-tight">{t(label)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        {status === 'local' ? (
          <>
            <RecentCard title="dashboard.recentSessions" empty="dashboard.emptySessions" icon={CalendarDays} />
            <RecentCard title="dashboard.recentExercises" empty="dashboard.emptyExercises" icon={BookOpen} />
            <RecentCard title="dashboard.recentBoards" empty="dashboard.emptyBoards" icon={Layers} />
          </>
        ) : (
          <RecentFromDatabase />
        )}
      </div>

      <Card className="mt-4 p-5">
        <h2 className="mb-3 font-semibold">{t('dashboard.gettingStarted')}</h2>
        <ol className="flex flex-col gap-2 text-sm text-muted">
          {STEPS.map((step, index) => (
            <li key={step} className="flex gap-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-bold text-accent">
                {index + 1}
              </span>
              {t(step)}
            </li>
          ))}
        </ol>
      </Card>
    </>
  )
}
