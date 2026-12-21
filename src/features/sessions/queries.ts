import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { t } from '@/i18n'
import { showToast } from '@/ui/toast'
import { errorMessage } from '@/features/legends/queries'
import { exerciseKeys } from '@/features/exercises/queries'
import type { SessionDetail, SessionItem } from '@/domain/session/types'
import * as api from './api'

export const sessionKeys = {
  all: ['sessions'] as const,
  list: () => [...sessionKeys.all, 'list'] as const,
  detail: (id: string) => [...sessionKeys.all, 'detail', id] as const,
}

export const useSessions = () => useQuery({ queryKey: sessionKeys.list(), queryFn: api.listSessions })

export const useSession = (id: string) => useQuery({ queryKey: sessionKeys.detail(id), queryFn: () => api.getSession(id) })

const toastError = (error: unknown) => showToast(errorMessage(error), 'error')

export function useCreateSession() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ title, date }: { title: string; date: string | null }) => api.createSession(title, date),
    onError: toastError,
    onSettled: () => client.invalidateQueries({ queryKey: sessionKeys.list() }),
  })
}

export function useDeleteSession() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: api.deleteSession,
    onSuccess: () => showToast(t('sessions.deleted')),
    onError: toastError,
    onSettled: () => client.invalidateQueries({ queryKey: sessionKeys.list() }),
  })
}

export function useDuplicateSession() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) => api.duplicateSession(id, title),
    onSuccess: () => showToast(t('sessions.duplicated')),
    onError: toastError,
    onSettled: () => client.invalidateQueries({ queryKey: sessionKeys.list() }),
  })
}

/** Item changes of one session; the session is reloaded afterwards (the list is reordered optimistically). */
export function useSessionItemActions(sessionId: string) {
  const client = useQueryClient()
  const key = sessionKeys.detail(sessionId)
  const refresh = () => Promise.all([client.invalidateQueries({ queryKey: key }), client.invalidateQueries({ queryKey: sessionKeys.list() })])

  const add = useMutation({
    mutationFn: (exerciseId: string) => api.addExerciseToSession(sessionId, exerciseId),
    onError: toastError,
    onSettled: refresh,
  })
  const update = useMutation({
    mutationFn: ({ id, ...patch }: { id: string; durationMin?: number | null; sessionNotes?: string }) => api.updateItem(id, patch),
    onError: toastError,
    onSettled: refresh,
  })
  const remove = useMutation({
    mutationFn: (id: string) => api.removeItem(id),
    onSuccess: () => showToast(t('sessions.item.removed')),
    onError: toastError,
    onSettled: refresh,
  })
  const reorder = useMutation({
    mutationFn: (items: SessionItem[]) => api.reorderItems(sessionId, items.map((i) => i.id)),
    onMutate: async (items) => {
      await client.cancelQueries({ queryKey: key })
      client.setQueryData<SessionDetail>(key, (old) => old && { ...old, items })
    },
    onError: toastError,
    onSettled: refresh,
  })
  const refreshFromLibrary = useMutation({
    mutationFn: (item: SessionItem) => api.refreshItem(item),
    onSuccess: () => showToast(t('sessions.item.refreshed')),
    onError: toastError,
    onSettled: refresh,
  })
  const saveToLibrary = useMutation({
    mutationFn: ({ item, mode }: { item: SessionItem; mode: 'original' | 'new' }) => api.saveItemToLibrary(item, mode),
    onSuccess: (_, { mode }) => showToast(t(mode === 'original' ? 'sessions.item.savedOriginal' : 'sessions.item.savedAsNew')),
    onError: toastError,
    onSettled: () => Promise.all([refresh(), client.invalidateQueries({ queryKey: exerciseKeys.all })]),
  })
  return { add, update, remove, reorder, refreshFromLibrary, saveToLibrary }
}
