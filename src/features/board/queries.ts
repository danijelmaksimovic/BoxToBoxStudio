import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { t } from '@/i18n'
import { showToast } from '@/ui/toast'
import { errorMessage } from '@/features/legends/queries'
import * as api from './api'

export const boardKeys = {
  all: ['boards'] as const,
  list: () => [...boardKeys.all, 'list'] as const,
  detail: (id: string) => [...boardKeys.all, 'detail', id] as const,
}

export const useBoards = () => useQuery({ queryKey: boardKeys.list(), queryFn: api.listBoards })

/** Loaded once per editor visit; the editor then owns the document (no background refetch). */
export const useBoard = (id: string) =>
  useQuery({ queryKey: boardKeys.detail(id), queryFn: () => api.getBoard(id), staleTime: Infinity, gcTime: 0 })

export function useCreateBoard() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: api.BoardInput) => api.createBoard(input),
    onError: (error) => showToast(errorMessage(error), 'error'),
    onSettled: () => client.invalidateQueries({ queryKey: boardKeys.list() }),
  })
}

export function useDeleteBoard() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.deleteBoard(id),
    onSuccess: () => showToast(t('board.deleted')),
    onError: (error) => showToast(errorMessage(error), 'error'),
    onSettled: () => client.invalidateQueries({ queryKey: boardKeys.list() }),
  })
}
