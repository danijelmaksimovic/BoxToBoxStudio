import { Link } from 'react-router'
import { ChevronRight } from 'lucide-react'
import { t } from '@/i18n'
import { Card } from '@/ui/Card'
import { PageHeader } from '@/ui/PageHeader'
import { NAV_ITEMS } from '@/app/navigation'

/** Mobile "Više" page: navigation items that do not fit into the bottom bar. */
export function MorePage() {
  return (
    <>
      <PageHeader title={t('nav.more')} />
      <Card>
        <ul className="divide-y divide-border">
          {NAV_ITEMS.filter((item) => !item.mobile).map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <Link to={to} className="flex min-h-14 items-center gap-3 px-4 font-medium hover:bg-surface-2">
                <Icon className="size-5 text-muted" aria-hidden="true" />
                <span className="flex-1">{t(label)}</span>
                <ChevronRight className="size-5 text-muted" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </>
  )
}
