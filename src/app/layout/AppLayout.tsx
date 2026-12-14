import { NavLink, Outlet } from 'react-router'
import { MoreHorizontal } from 'lucide-react'
import { t } from '@/i18n'
import { cn } from '@/lib/cn'
import { Logo } from '@/ui/Logo'
import { NAV_ITEMS } from '../navigation'
import { useAuth } from '../auth/useAuth'

const sideLink = ({ isActive }: { isActive: boolean }) =>
  cn(
    'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
    isActive ? 'bg-nav-active text-nav-fg' : 'text-nav-muted hover:bg-nav-active hover:text-nav-fg',
  )

const bottomLink = ({ isActive }: { isActive: boolean }) =>
  cn(
    'flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium',
    isActive ? 'text-accent' : 'text-muted',
  )

const mobileItems = NAV_ITEMS.filter((item) => item.mobile)

export function AppLayout() {
  const { status } = useAuth()

  return (
    <div className="min-h-dvh lg:pl-64">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col bg-nav px-4 py-5 text-nav-fg lg:flex">
        <Logo className="mb-8 px-2" />
        <nav aria-label={t('nav.main')} className="flex flex-col gap-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'} className={sideLink}>
              <Icon className="size-5" aria-hidden="true" />
              {t(label)}
            </NavLink>
          ))}
        </nav>
        <p className="mt-auto px-2 text-xs text-nav-muted">{t('app.tagline')}</p>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-20 flex h-14 items-center border-b border-border bg-surface/95 px-4 pt-[env(safe-area-inset-top)] backdrop-blur lg:hidden">
        <Logo />
      </header>

      {status === 'local' && (
        <div role="note" className="border-b border-border bg-surface-2 px-4 py-2 text-center text-xs text-muted">
          {t('system.localModeBanner')}
        </div>
      )}

      <main className="mx-auto w-full max-w-6xl px-4 pt-6 pb-[calc(5rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-8 lg:pb-10">
        <Outlet />
      </main>

      {/* Mobile bottom navigation */}
      <nav
        aria-label={t('nav.main')}
        className="fixed inset-x-0 bottom-0 z-20 flex border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {mobileItems.map(({ to, label, shortLabel, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} className={bottomLink}>
            <Icon className="size-6" aria-hidden="true" />
            {t(shortLabel ?? label)}
          </NavLink>
        ))}
        <NavLink to="/more" className={bottomLink}>
          <MoreHorizontal className="size-6" aria-hidden="true" />
          {t('nav.more')}
        </NavLink>
      </nav>
    </div>
  )
}
