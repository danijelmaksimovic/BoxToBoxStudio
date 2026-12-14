import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ArrowLeft, Copy, Pencil, Plus, Search, Star, Tags, Trash2 } from 'lucide-react'
import { t } from '@/i18n'
import { cn } from '@/lib/cn'
import { useAuth } from '@/app/auth/useAuth'
import { RequiresDatabase } from '@/app/auth/RequiresDatabase'
import { matchesSearch } from '@/domain/legend/text'
import type { LegendDetail, LegendSymbol } from '@/domain/legend/types'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { ConfirmDialog } from '@/ui/ConfirmDialog'
import { EmptyState } from '@/ui/EmptyState'
import { Menu } from '@/ui/Menu'
import { SortableList } from '@/ui/SortableList'
import { Spinner } from '@/ui/Spinner'
import { showToast } from '@/ui/toast'
import { getSymbolUsage } from './api'
import { CategoriesDialog } from './CategoriesDialog'
import { LegendFormDialog } from './LegendFormDialog'
import { errorMessage, useCreateSymbol, useDeleteSymbol, useLegend, useReorder, useUpdateLegend } from './queries'
import { SymbolPreview } from './render/SymbolPreview'
import { SymbolFormDialog } from './SymbolFormDialog'
import { useLegendActions } from './useLegendActions'

export function LegendEditorPage() {
  const { status } = useAuth()
  const { legendId = '' } = useParams()
  if (status === 'local') return <RequiresDatabase />
  return <LegendEditor legendId={legendId} />
}

type SymbolDialogState = { mode: 'closed' } | { mode: 'create'; categoryId?: string } | { mode: 'edit'; symbol: LegendSymbol }

function LegendEditor({ legendId }: { legendId: string }) {
  const legend = useLegend(legendId)
  const navigate = useNavigate()
  const actions = useLegendActions({ afterDelete: () => navigate('/legends') })

  if (legend.isPending) return <Spinner />
  if (legend.isError)
    return (
      <Card>
        <EmptyState
          title={errorMessage(legend.error)}
          action={
            <Link to="/legends" className="text-accent underline">
              {t('legends.backToList')}
            </Link>
          }
        />
      </Card>
    )
  return <LegendEditorContent legend={legend.data} actions={actions} />
}

function LegendEditorContent({ legend, actions }: { legend: LegendDetail; actions: ReturnType<typeof useLegendActions> }) {
  const [query, setQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null)
  const [symbolDialog, setSymbolDialog] = useState<SymbolDialogState>({ mode: 'closed' })
  const [editingLegend, setEditingLegend] = useState(false)
  const [managingCategories, setManagingCategories] = useState(false)
  const [deleting, setDeleting] = useState<{ symbol: LegendSymbol; usage: number } | null>(null)
  const updateLegend = useUpdateLegend()
  const createSymbol = useCreateSymbol()
  const deleteSymbol = useDeleteSymbol()
  const reorder = useReorder('symbols', legend.id)

  const searching = query.trim() !== ''
  const sections = useMemo(
    () =>
      legend.categories
        .filter((category) => !categoryFilter || category.id === categoryFilter)
        .map((category) => ({
          category,
          symbols: legend.symbols.filter(
            (symbol) => symbol.categoryId === category.id && matchesSearch(query, symbol.name, symbol.description),
          ),
        }))
        .filter((section) => !searching || section.symbols.length > 0),
    [legend, categoryFilter, query, searching],
  )

  async function requestDelete(symbol: LegendSymbol) {
    try {
      setDeleting({ symbol, usage: await getSymbolUsage(symbol.id) })
    } catch (error) {
      showToast(errorMessage(error), 'error')
    }
  }

  function duplicate(symbol: LegendSymbol) {
    const { id: _id, legendId: _l, sortOrder: _s, updatedAt: _u, ...input } = symbol
    createSymbol.mutate({
      legendId: legend.id,
      input: { ...input, name: `${symbol.name} ${t('common.copySuffix')}`.slice(0, 60) },
      sortOrder: Math.max(0, ...legend.symbols.filter((s) => s.categoryId === symbol.categoryId).map((s) => s.sortOrder)) + 1,
    })
  }

  return (
    <>
      <Link to="/legends" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-text">
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t('legends.backToList')}
      </Link>

      <header className="mb-5 flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {legend.name}
            {legend.isDefault && (
              <span className="ml-3 inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 align-middle text-xs font-medium text-accent">
                <Star className="size-3" aria-hidden="true" />
                {t('legends.default')}
              </span>
            )}
          </h1>
          {legend.description && <p className="mt-1 text-muted">{legend.description}</p>}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={() => setManagingCategories(true)}>
            <Tags className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">{t('categories.manage')}</span>
          </Button>
          <Button onClick={() => setSymbolDialog({ mode: 'create', categoryId: categoryFilter ?? undefined })}>
            <Plus className="size-4" aria-hidden="true" />
            {t('symbols.newSymbol')}
          </Button>
          <Menu
            label={`${t('common.actions')}: ${legend.name}`}
            items={[
              { label: t('legends.editLegend'), icon: <Pencil className="size-4" aria-hidden="true" />, onSelect: () => setEditingLegend(true) },
              ...actions.menuItems(legend),
            ]}
          />
        </div>
      </header>

      <div className="mb-5 flex flex-col gap-3">
        <label className="relative block max-w-md">
          <span className="sr-only">{t('common.search')}</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            type="search"
            value={query}
            placeholder={t('symbols.searchPlaceholder')}
            onChange={(e) => setQuery(e.target.value)}
            className="h-11 w-full rounded-lg border border-border bg-surface pr-3 pl-9"
          />
        </label>
        <div role="group" aria-label={t('symbols.category')} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          {[{ id: null as string | null, name: t('common.all') }, ...legend.categories].map((category) => (
            <button
              key={category.id ?? 'all'}
              type="button"
              aria-pressed={categoryFilter === category.id}
              onClick={() => setCategoryFilter(category.id)}
              className={cn(
                'h-9 shrink-0 rounded-full border px-3 text-sm whitespace-nowrap',
                categoryFilter === category.id ? 'border-accent bg-accent-soft font-medium text-accent' : 'border-border bg-surface hover:bg-surface-2',
              )}
            >
              {category.name}
            </button>
          ))}
        </div>
        {searching && <p className="text-xs text-muted">{t('symbols.reorderHint')}</p>}
      </div>

      {sections.length === 0 ? (
        <Card>
          <EmptyState title={t('symbols.noResults')} />
        </Card>
      ) : (
        <div className="flex flex-col gap-6">
          {sections.map(({ category, symbols }) => (
            <section key={category.id} aria-labelledby={`cat-${category.id}`}>
              <h2 id={`cat-${category.id}`} className="mb-2 flex items-center gap-2 text-sm font-semibold tracking-wide text-muted uppercase">
                {category.name}
                <span className="rounded-full bg-surface-2 px-2 text-xs font-medium normal-case">{symbols.length}</span>
              </h2>
              {symbols.length === 0 ? (
                <button
                  type="button"
                  onClick={() => setSymbolDialog({ mode: 'create', categoryId: category.id })}
                  className="w-full rounded-xl border border-dashed border-border p-4 text-sm text-muted hover:bg-surface-2"
                >
                  {t('symbols.emptyCategory')} <span className="text-accent">+ {t('symbols.newSymbol')}</span>
                </button>
              ) : (
                <SortableList
                  items={symbols}
                  disabled={searching}
                  handleLabel={t('symbols.dragHandle')}
                  onReorder={(items) => reorder.mutate(items.map((item) => item.id))}
                  className="flex flex-col gap-2"
                  renderItem={(symbol, handle) => (
                    <div className={cn('flex items-center gap-2 rounded-xl border border-border bg-surface p-2', !symbol.isActive && 'opacity-60')}>
                      {handle}
                      <button
                        type="button"
                        onClick={() => setSymbolDialog({ mode: 'edit', symbol })}
                        className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-1 text-left hover:bg-surface-2"
                      >
                        <SymbolPreview appearance={symbol} className="size-12 shrink-0" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">
                            {symbol.name}
                            {!symbol.isActive && (
                              <span className="ml-2 rounded bg-surface-2 px-1.5 py-0.5 text-xs font-normal text-muted">{t('symbols.inactive')}</span>
                            )}
                          </span>
                          {symbol.description && <span className="block truncate text-sm text-muted">{symbol.description}</span>}
                        </span>
                      </button>
                      <Menu
                        label={`${t('common.actions')}: ${symbol.name}`}
                        items={[
                          { label: t('common.edit'), icon: <Pencil className="size-4" aria-hidden="true" />, onSelect: () => setSymbolDialog({ mode: 'edit', symbol }) },
                          { label: t('common.duplicate'), icon: <Copy className="size-4" aria-hidden="true" />, onSelect: () => duplicate(symbol) },
                          { label: t('common.delete'), icon: <Trash2 className="size-4" aria-hidden="true" />, danger: true, onSelect: () => void requestDelete(symbol) },
                        ]}
                      />
                    </div>
                  )}
                />
              )}
            </section>
          ))}
        </div>
      )}

      <SymbolFormDialog
        open={symbolDialog.mode !== 'closed'}
        onClose={() => setSymbolDialog({ mode: 'closed' })}
        legend={legend}
        symbol={symbolDialog.mode === 'edit' ? symbolDialog.symbol : undefined}
        defaultCategoryId={symbolDialog.mode === 'create' ? symbolDialog.categoryId : undefined}
        onRequestDelete={(symbol) => {
          setSymbolDialog({ mode: 'closed' })
          void requestDelete(symbol)
        }}
      />
      <CategoriesDialog open={managingCategories} onClose={() => setManagingCategories(false)} legend={legend} />
      <LegendFormDialog
        open={editingLegend}
        title={t('legends.editLegend')}
        submitLabel={t('common.save')}
        initial={{ name: legend.name, description: legend.description }}
        onClose={() => setEditingLegend(false)}
        onSubmit={(input) => updateLegend.mutateAsync({ id: legend.id, input })}
      />
      <ConfirmDialog
        open={deleting !== null}
        title={t('symbols.deleteSymbol')}
        confirmLabel={t('common.delete')}
        danger
        busy={deleteSymbol.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteSymbol.mutate(deleting.symbol.id, { onSettled: () => setDeleting(null) })}
      >
        {deleting && (
          <>
            <p>{t('symbols.deleteText', { name: deleting.symbol.name })}</p>
            {deleting.usage > 0 && <p className="mt-2 font-medium text-warning">{t('symbols.deleteInUse', { count: deleting.usage })}</p>}
          </>
        )}
      </ConfirmDialog>
      {actions.dialogs}
    </>
  )
}
