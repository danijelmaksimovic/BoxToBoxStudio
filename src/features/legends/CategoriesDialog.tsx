import { useState } from 'react'
import { Lock, Plus, Trash2 } from 'lucide-react'
import { t } from '@/i18n'
import { categoryNameSchema } from '@/domain/legend/schemas'
import type { LegendDetail } from '@/domain/legend/types'
import { Button } from '@/ui/Button'
import { Dialog } from '@/ui/Dialog'
import { IconButton } from '@/ui/IconButton'
import { SortableList } from '@/ui/SortableList'
import { useCreateCategory, useDeleteCategory, useRenameCategory, useReorder } from './queries'

export function CategoriesDialog({ open, onClose, legend }: { open: boolean; onClose: () => void; legend: LegendDetail }) {
  return (
    <Dialog open={open} onClose={onClose} title={t('categories.title')}>
      <CategoriesEditor legend={legend} />
    </Dialog>
  )
}

function CategoriesEditor({ legend }: { legend: LegendDetail }) {
  const rename = useRenameCategory()
  const remove = useDeleteCategory()
  const create = useCreateCategory()
  const reorder = useReorder('categories', legend.id)
  const [newName, setNewName] = useState('')
  const counts = new Map<string, number>()
  for (const symbol of legend.symbols) counts.set(symbol.categoryId, (counts.get(symbol.categoryId) ?? 0) + 1)

  function commitRename(id: string, current: string, value: string) {
    const parsed = categoryNameSchema.safeParse(value)
    if (parsed.success && parsed.data !== current) rename.mutate({ id, name: parsed.data })
  }

  function add() {
    const parsed = categoryNameSchema.safeParse(newName)
    if (!parsed.success) return
    const sortOrder = Math.max(0, ...legend.categories.filter((c) => c.systemKey !== 'custom').map((c) => c.sortOrder)) + 1
    create.mutate({ legendId: legend.id, name: parsed.data, sortOrder }, { onSuccess: () => setNewName('') })
  }

  return (
    <div className="flex flex-col gap-4">
      <SortableList
        items={legend.categories}
        handleLabel={t('symbols.dragHandle')}
        onReorder={(items) => reorder.mutate(items.map((item) => item.id))}
        className="flex flex-col gap-2"
        renderItem={(category, handle) => (
          <div className="flex items-center gap-2 rounded-lg border border-border bg-surface p-1.5">
            {handle}
            <input
              aria-label={`${t('categories.rename')}: ${category.name}`}
              defaultValue={category.name}
              maxLength={60}
              onBlur={(e) => commitRename(category.id, category.name, e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              className="h-10 min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-2 hover:border-border focus:border-border"
            />
            <span className="w-8 text-center text-xs text-muted">{counts.get(category.id) ?? 0}</span>
            {category.systemKey === 'custom' ? (
              <span title={t('categories.protectedHint')} className="inline-flex size-11 items-center justify-center text-muted">
                <Lock className="size-4" aria-label={t('categories.protectedHint')} />
              </span>
            ) : (
              <IconButton
                label={`${t('common.delete')}: ${category.name}`}
                icon={<Trash2 className="size-4" />}
                className="text-danger"
                onClick={() => remove.mutate(category.id)}
              />
            )}
          </div>
        )}
      />
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          add()
        }}
      >
        <input
          aria-label={t('categories.newName')}
          placeholder={t('categories.newName')}
          value={newName}
          maxLength={60}
          onChange={(e) => setNewName(e.target.value)}
          className="h-11 min-w-0 flex-1 rounded-lg border border-border bg-surface px-3"
        />
        <Button type="submit" variant="secondary" disabled={!newName.trim() || create.isPending}>
          <Plus className="size-4" aria-hidden="true" />
          {t('categories.add')}
        </Button>
      </form>
    </div>
  )
}
