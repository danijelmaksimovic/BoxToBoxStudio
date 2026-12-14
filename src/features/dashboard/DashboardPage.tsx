import { Link } from 'react-router'
import { BookOpen, CalendarDays, CalendarPlus, Layers, PlusSquare, Shapes } from 'lucide-react'
import { t, type MessageKey } from '@/i18n'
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

const RECENT: { title: MessageKey; empty: MessageKey; icon: typeof Layers }[] = [
  { title: 'dashboard.recentSessions', empty: 'dashboard.emptySessions', icon: CalendarDays },
  { title: 'dashboard.recentExercises', empty: 'dashboard.emptyExercises', icon: BookOpen },
  { title: 'dashboard.recentBoards', empty: 'dashboard.emptyBoards', icon: Layers },
]

const STEPS: MessageKey[] = ['dashboard.stepLegend', 'dashboard.stepExercise', 'dashboard.stepSession']

export function DashboardPage() {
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
        {RECENT.map(({ title, empty, icon: Icon }) => (
          <Card key={title} className="flex flex-col">
            <h2 className="border-b border-border px-4 py-3 font-semibold">{t(title)}</h2>
            <EmptyState icon={<Icon className="size-8" aria-hidden="true" />} title={t(empty)} />
          </Card>
        ))}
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
