import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { t, type MessageKey } from '@/i18n'
import { AppError } from '@/lib/errors'
import { showToast } from '@/ui/toast'
import type { LegendDetail } from '@/domain/legend/types'
import * as api from './api'

export const legendKeys = {
  all: ['legends'] as const,
  list: () => [...legendKeys.all, 'list'] as const,
  detail: (id: string) => [...legendKeys.all, 'detail', id] as const,
}

export function errorMessage(error: unknown): string {
  return t(error instanceof AppError ? error.messageKey : 'errors.generic')
}

export function useLegends() {
  return useQuery({ queryKey: legendKeys.list(), queryFn: api.listLegendsWithBootstrap })
}

export function useLegend(id: string) {
  return useQuery({ queryKey: legendKeys.detail(id), queryFn: () => api.getLegend(id) })
}

/**
 * Mutation that refreshes all legend queries afterwards and reports success/failure with a toast.
 */
function useLegendMutation<TVars, TResult = void>(fn: (vars: TVars) => Promise<TResult>, success?: MessageKey) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (vars: TVars) => fn(vars),
    onSuccess: () => {
      if (success) showToast(t(success))
    },
    onError: (error) => showToast(errorMessage(error), 'error'),
    onSettled: () => client.invalidateQueries({ queryKey: legendKeys.all }),
  })
}

export const useCreateLegend = () => useLegendMutation(api.createLegend, 'legends.created')
export const useUpdateLegend = () =>
  useLegendMutation((v: { id: string; input: Parameters<typeof api.updateLegend>[1] }) => api.updateLegend(v.id, v.input), 'legends.saved')
export const useDuplicateLegend = () =>
  useLegendMutation((v: { legend: LegendDetail; name: string }) => api.duplicateLegend(v.legend, v.name), 'legends.duplicated')
export const useSetDefaultLegend = () => useLegendMutation(api.setDefaultLegend, 'legends.defaultSet')
export const useDeleteLegend = () => useLegendMutation(api.deleteLegend, 'legends.deleted')
export const useImportLegend = () => useLegendMutation((payload: Parameters<typeof api.importLegend>[0]) => api.importLegend(payload), 'legends.imported')

export const useCreateCategory = () =>
  useLegendMutation((v: { legendId: string; name: string; sortOrder: number }) => api.createCategory(v.legendId, v.name, v.sortOrder), 'categories.created')
export const useRenameCategory = () =>
  useLegendMutation((v: { id: string; name: string }) => api.renameCategory(v.id, v.name), 'legends.saved')
export const useDeleteCategory = () => useLegendMutation(api.deleteCategory, 'categories.deleted')

export const useCreateSymbol = () =>
  useLegendMutation(
    (v: { legendId: string; input: Parameters<typeof api.createSymbol>[1]; sortOrder: number }) => api.createSymbol(v.legendId, v.input, v.sortOrder),
    'symbols.created',
  )
export const useUpdateSymbol = () =>
  useLegendMutation((v: { id: string; input: Parameters<typeof api.updateSymbol>[1] }) => api.updateSymbol(v.id, v.input), 'symbols.saved')
export const useDeleteSymbol = () => useLegendMutation(api.deleteSymbol, 'symbols.deleted')

/** Reorder with an optimistic cache update, so the list does not jump back while saving. */
export function useReorder(kind: 'symbols' | 'categories', legendId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (ids: string[]) => (kind === 'symbols' ? api.reorderSymbols(ids) : api.reorderCategories(ids)),
    onMutate: async (ids) => {
      const key = legendKeys.detail(legendId)
      await client.cancelQueries({ queryKey: key })
      const previous = client.getQueryData<LegendDetail>(key)
      if (previous) {
        const position = new Map(ids.map((id, index) => [id, index + 1]))
        const apply = <T extends { id: string; sortOrder: number }>(items: T[]) =>
          items
            .map((item) => (position.has(item.id) ? { ...item, sortOrder: position.get(item.id)! } : item))
            .sort((a, b) => a.sortOrder - b.sortOrder)
        client.setQueryData<LegendDetail>(key, {
          ...previous,
          [kind]: apply(previous[kind] as { id: string; sortOrder: number }[]),
        } as LegendDetail)
      }
      return { previous }
    },
    onError: (error, _ids, context) => {
      if (context?.previous) client.setQueryData(legendKeys.detail(legendId), context.previous)
      showToast(errorMessage(error), 'error')
    },
    onSettled: () => client.invalidateQueries({ queryKey: legendKeys.all }),
  })
}
