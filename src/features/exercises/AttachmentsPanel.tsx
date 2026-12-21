import { useRef, useState } from 'react'
import { ImagePlus, Trash2 } from 'lucide-react'
import { t } from '@/i18n'
import { attachmentProblem } from '@/domain/exercise/schemas'
import { MAX_ATTACHMENTS, type ExerciseAttachment } from '@/domain/exercise/types'
import { errorMessage } from '@/features/legends/queries'
import { Button } from '@/ui/Button'
import { ConfirmDialog } from '@/ui/ConfirmDialog'
import { IconButton } from '@/ui/IconButton'
import { Spinner } from '@/ui/Spinner'
import { showToast } from '@/ui/toast'
import { useAttachmentActions, useAttachments, useAttachmentUrls } from './queries'

/** Images of an exercise: private files, shown through temporary links. */
export function AttachmentsPanel({ exerciseId }: { exerciseId: string }) {
  const attachments = useAttachments(exerciseId)
  const list = attachments.data ?? []
  const urls = useAttachmentUrls(list.map((a) => a.storagePath))
  const { upload, remove, caption } = useAttachmentActions(exerciseId)
  const input = useRef<HTMLInputElement>(null)
  const [deleting, setDeleting] = useState<ExerciseAttachment | null>(null)
  const full = list.length >= MAX_ATTACHMENTS

  const pick = (files: FileList | null) => {
    if (!files?.length) return
    const valid: File[] = []
    for (const file of files) {
      const problem = attachmentProblem(file)
      if (problem) showToast(t('exercises.attachments.failed', { name: file.name, reason: t(problem) }), 'error')
      else valid.push(file)
    }
    const room = MAX_ATTACHMENTS - list.length
    if (valid.length > room) showToast(t('errors.attachmentLimit'), 'error')
    if (valid.length && room > 0) upload.mutate(valid.slice(0, room))
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" disabled={full || upload.isPending} onClick={() => input.current?.click()}>
          <ImagePlus className="size-4" aria-hidden="true" />
          {upload.isPending ? t('exercises.attachments.uploading') : t('exercises.attachments.add')}
        </Button>
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          hidden
          data-testid="attachment-input"
          onChange={(e) => {
            pick(e.target.files)
            e.target.value = ''
          }}
        />
        <p className="text-xs text-muted">{t('exercises.attachments.hint')}</p>
      </div>

      {attachments.isPending ? (
        <Spinner />
      ) : attachments.isError ? (
        <p className="text-sm text-danger">{errorMessage(attachments.error)}</p>
      ) : list.length === 0 ? (
        <p className="text-sm text-muted">{t('exercises.attachments.empty')}</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {list.map((a) => {
            const url = urls.data?.[a.storagePath]
            return (
              <li key={a.id} className="overflow-hidden rounded-xl border border-border bg-surface">
                <a href={url} target="_blank" rel="noreferrer" aria-label={t('exercises.attachments.open')} className="block aspect-[4/3] bg-surface-2">
                  {url && <img src={url} alt={a.caption} loading="lazy" className="size-full object-cover" />}
                </a>
                <div className="flex items-center gap-1 p-2">
                  <input
                    aria-label={t('exercises.attachments.caption')}
                    placeholder={t('exercises.attachments.caption')}
                    defaultValue={a.caption}
                    maxLength={200}
                    onBlur={(e) => e.target.value.trim() !== a.caption && caption.mutate({ id: a.id, caption: e.target.value })}
                    className="h-10 min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-2 text-sm hover:border-border focus:border-border"
                  />
                  <IconButton label={t('exercises.attachments.delete')} icon={<Trash2 className="size-4" />} onClick={() => setDeleting(a)} />
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <ConfirmDialog
        open={deleting !== null}
        title={t('exercises.attachments.delete')}
        confirmLabel={t('common.delete')}
        danger
        busy={remove.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting, { onSettled: () => setDeleting(null) })}
      >
        {t('exercises.attachments.deleteText')}
      </ConfirmDialog>
    </div>
  )
}
