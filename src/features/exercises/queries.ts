import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { t } from '@/i18n'
import { showToast } from '@/ui/toast'
import { errorMessage } from '@/features/legends/queries'
import type { ExerciseAttachment } from '@/domain/exercise/types'
import * as api from './api'

export const exerciseKeys = {
  all: ['exercises'] as const,
  list: () => [...exerciseKeys.all, 'list'] as const,
  categories: () => [...exerciseKeys.all, 'categories'] as const,
  detail: (id: string) => [...exerciseKeys.all, 'detail', id] as const,
  attachments: (id: string) => [...exerciseKeys.all, 'attachments', id] as const,
  urls: (paths: string[]) => [...exerciseKeys.all, 'urls', ...paths] as const,
}

export const useExerciseCategories = () => useQuery({ queryKey: exerciseKeys.categories(), queryFn: api.listCategories, staleTime: 60 * 60 * 1000 })

export const useExercises = () => useQuery({ queryKey: exerciseKeys.list(), queryFn: api.listExercises })

/** Loaded once per editor visit; the editor then owns the data (no background refetch). */
export const useExercise = (id: string) =>
  useQuery({ queryKey: exerciseKeys.detail(id), queryFn: () => api.getExercise(id), staleTime: Infinity, gcTime: 0 })

export const useAttachments = (exerciseId: string) =>
  useQuery({ queryKey: exerciseKeys.attachments(exerciseId), queryFn: () => api.listAttachments(exerciseId) })

/** Signed links expire after an hour; refreshed a little earlier. */
export const useAttachmentUrls = (paths: string[]) =>
  useQuery({ queryKey: exerciseKeys.urls(paths), queryFn: () => api.attachmentUrls(paths), enabled: paths.length > 0, staleTime: 50 * 60 * 1000 })

export function useCreateExercise() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: api.createExercise,
    onError: (error) => showToast(errorMessage(error), 'error'),
    onSettled: () => client.invalidateQueries({ queryKey: exerciseKeys.list() }),
  })
}

export function useDeleteExercise() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: api.deleteExercise,
    onSuccess: () => showToast(t('exercises.deleted')),
    onError: (error) => showToast(errorMessage(error), 'error'),
    onSettled: () => client.invalidateQueries({ queryKey: exerciseKeys.list() }),
  })
}

export const copyTitle = (title: string) => `${title.slice(0, 120 - t('common.copySuffix').length - 1)} ${t('common.copySuffix')}`

export function useDuplicateExercise() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const source = await api.getExercise(id)
      return api.duplicateExercise(source, copyTitle(source.fields.title))
    },
    onSuccess: ({ imagesCopied }) => showToast(imagesCopied ? t('exercises.duplicated') : t('exercises.duplicateImagesFailed'), imagesCopied ? 'success' : 'error'),
    onError: (error) => showToast(errorMessage(error), 'error'),
    onSettled: () => client.invalidateQueries({ queryKey: exerciseKeys.list() }),
  })
}

export function useAttachmentActions(exerciseId: string) {
  const client = useQueryClient()
  const refresh = () => client.invalidateQueries({ queryKey: exerciseKeys.attachments(exerciseId) })
  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      const start = (client.getQueryData<ExerciseAttachment[]>(exerciseKeys.attachments(exerciseId)) ?? []).length
      let done = 0
      for (const [i, file] of files.entries()) {
        try {
          await api.uploadAttachment(exerciseId, file, start + i)
          done++
        } catch (error) {
          showToast(t('exercises.attachments.failed', { name: file.name, reason: errorMessage(error) }), 'error')
        }
      }
      return done
    },
    onSuccess: (done) => done > 0 && showToast(t('exercises.attachments.uploaded', { count: done })),
    onSettled: refresh,
  })
  const remove = useMutation({
    mutationFn: api.deleteAttachment,
    onError: (error) => showToast(errorMessage(error), 'error'),
    onSettled: refresh,
  })
  const caption = useMutation({
    mutationFn: ({ id, caption }: { id: string; caption: string }) => api.updateAttachmentCaption(id, caption),
    onError: (error) => showToast(errorMessage(error), 'error'),
    onSettled: refresh,
  })
  return { upload, remove, caption }
}
