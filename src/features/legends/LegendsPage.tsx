import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { Plus, Star, Upload } from 'lucide-react'
import { t } from '@/i18n'
import { useAuth } from '@/app/auth/useAuth'
import { RequiresDatabase } from '@/app/auth/RequiresDatabase'
import type { LegendSummary } from '@/domain/legend/types'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { EmptyState } from '@/ui/EmptyState'
import { Menu } from '@/ui/Menu'
import { PageHeader } from '@/ui/PageHeader'
import { Spinner } from '@/ui/Spinner'
import { ImportLegendDialog } from './ImportLegendDialog'
import { LegendFormDialog } from './LegendFormDialog'
import { errorMessage, useCreateLegend, useLegends } from './queries'
import { SymbolPreview } from './render/SymbolPreview'
import { useLegendActions } from './useLegendActions'

export function LegendsPage() {
  const { status } = useAuth()
  return (
    <>
      <PageHeader title={t('legends.title')} subtitle={t('legends.subtitle')} actions={status !== 'local' && <LegendsHeaderActions />} />
      {status === 'local' ? <RequiresDatabase /> : <LegendList />}
    </>
  )
}

function LegendsHeaderActions() {
  const [creating, setCreating] = useState(false)
  const [importing, setImporting] = useState(false)
  const create = useCreateLegend()
  const navigate = useNavigate()
  return (
    <>
      <Button variant="secondary" onClick={() => setImporting(true)}>
        <Upload className="size-4" aria-hidden="true" />
        {t('legends.import')}
      </Button>
      <Button onClick={() => setCreating(true)}>
        <Plus className="size-4" aria-hidden="true" />
        {t('legends.newLegend')}
      </Button>
      <LegendFormDialog
        open={creating}
        title={t('legends.newLegend')}
        submitLabel={t('common.create')}
        initial={{ name: '', description: '' }}
        onClose={() => setCreating(false)}
        onSubmit={async (input) => navigate(`/legends/${await create.mutateAsync(input)}`)}
      />
      <ImportLegendDialog open={importing} onClose={() => setImporting(false)} />
    </>
  )
}

function LegendList() {
  const legends = useLegends()
  const actions = useLegendActions()

  if (legends.isPending) return <Spinner />
  if (legends.isError)
    return (
      <Card>
        <EmptyState
          title={t('legends.loadError')}
          description={errorMessage(legends.error)}
          action={
            <Button variant="secondary" onClick={() => void legends.refetch()}>
              {t('common.retry')}
            </Button>
          }
        />
      </Card>
    )
  if (legends.data.length === 0) return <EmptyState title={t('legends.empty')} />

  return (
    <>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {legends.data.map((legend) => (
          <li key={legend.id}>
            <LegendCard legend={legend} menu={<Menu label={`${t('common.actions')}: ${legend.name}`} items={actions.menuItems(legend)} />} />
          </li>
        ))}
      </ul>
      {actions.dialogs}
    </>
  )
}

function LegendCard({ legend, menu }: { legend: LegendSummary; menu: ReactNode }) {
  const active = legend.symbols.filter((s) => s.isActive)
  return (
    <Card className="flex h-full flex-col">
      <div className="flex items-start gap-2 p-4 pb-2">
        <div className="min-w-0 flex-1">
          <Link to={`/legends/${legend.id}`} className="font-semibold hover:underline">
            {legend.name}
          </Link>
          {legend.isDefault && (
            <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 align-middle text-xs font-medium text-accent">
              <Star className="size-3" aria-hidden="true" />
              {t('legends.default')}
            </span>
          )}
          {legend.description && <p className="mt-1 line-clamp-2 text-sm text-muted">{legend.description}</p>}
        </div>
        {menu}
      </div>
      <Link to={`/legends/${legend.id}`} className="mt-auto block px-4 pb-4" tabIndex={-1} aria-hidden="true">
        <div className="flex flex-wrap gap-1.5">
          {active.slice(0, 10).map((symbol) => (
            <SymbolPreview key={symbol.id} appearance={symbol} className="size-9" />
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">{t('legends.symbolCount', { count: legend.symbols.length })}</p>
      </Link>
    </Card>
  )
}
