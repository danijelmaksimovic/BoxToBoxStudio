import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Copy, Download, Star, Trash2 } from 'lucide-react'
import { t } from '@/i18n'
import { downloadJson, slugify } from '@/lib/download'
import { toLegendExport } from '@/domain/legend/exchange'
import type { Legend, LegendDetail } from '@/domain/legend/types'
import { ConfirmDialog } from '@/ui/ConfirmDialog'
import type { MenuItem } from '@/ui/Menu'
import { showToast } from '@/ui/toast'
import { getLegend } from './api'
import { LegendFormDialog } from './LegendFormDialog'
import { errorMessage, legendKeys, useDeleteLegend, useDuplicateLegend, useSetDefaultLegend } from './queries'

/** Duplicate / export / set default / delete – shared by the legend list and the legend editor. */
export function useLegendActions(options?: { afterDelete?: () => void }) {
  const client = useQueryClient()
  const navigate = useNavigate()
  const duplicate = useDuplicateLegend()
  const setDefault = useSetDefaultLegend()
  const remove = useDeleteLegend()
  const [duplicating, setDuplicating] = useState<LegendDetail | null>(null)
  const [deleting, setDeleting] = useState<Legend | null>(null)

  const loadDetail = (id: string) => client.fetchQuery({ queryKey: legendKeys.detail(id), queryFn: () => getLegend(id) })

  async function withDetail(id: string, action: (detail: LegendDetail) => void) {
    try {
      action(await loadDetail(id))
    } catch (error) {
      showToast(errorMessage(error), 'error')
    }
  }

  function menuItems(legend: Legend): MenuItem[] {
    return [
      {
        label: t('legends.setDefault'),
        icon: <Star className="size-4" aria-hidden="true" />,
        disabled: legend.isDefault,
        onSelect: () => setDefault.mutate(legend.id),
      },
      {
        label: t('common.duplicate'),
        icon: <Copy className="size-4" aria-hidden="true" />,
        onSelect: () => void withDetail(legend.id, setDuplicating),
      },
      {
        label: t('legends.export'),
        icon: <Download className="size-4" aria-hidden="true" />,
        onSelect: () =>
          void withDetail(legend.id, (detail) => {
            downloadJson(`${slugify(detail.name)}.legend.json`, toLegendExport(detail))
            showToast(t('legends.exported'))
          }),
      },
      {
        label: t('legends.deleteLegend'),
        icon: <Trash2 className="size-4" aria-hidden="true" />,
        danger: true,
        onSelect: () => setDeleting(legend),
      },
    ]
  }

  const dialogs = (
    <>
      <LegendFormDialog
        open={duplicating !== null}
        title={t('common.duplicate')}
        submitLabel={t('common.duplicate')}
        initial={{
          name: duplicating ? `${duplicating.name} ${t('common.copySuffix')}`.slice(0, 80) : '',
          description: duplicating?.description ?? '',
        }}
        onClose={() => setDuplicating(null)}
        onSubmit={async (input) => {
          if (!duplicating) return
          const id = await duplicate.mutateAsync({ legend: { ...duplicating, description: input.description }, name: input.name })
          navigate(`/legends/${id}`)
        }}
      />
      <ConfirmDialog
        open={deleting !== null}
        title={t('legends.deleteLegend')}
        confirmLabel={t('common.delete')}
        danger
        busy={remove.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return
          remove.mutate(deleting.id, {
            onSuccess: () => options?.afterDelete?.(),
            onSettled: () => setDeleting(null),
          })
        }}
      >
        {deleting && t('legends.deleteLegendText', { name: deleting.name })}
      </ConfirmDialog>
    </>
  )

  return { menuItems, dialogs }
}
