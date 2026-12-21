import { useState } from 'react'
import { Download, Share2 } from 'lucide-react'
import { t } from '@/i18n'
import { Button } from '@/ui/Button'
import { Dialog } from '@/ui/Dialog'
import { showToast } from '@/ui/toast'
import { canShareFile, download, share, type ExportFile } from './files'

/**
 * Runs an export and hands the file over: computers download it at once; phones get a dialog, because the
 * share sheet must be opened by a fresh tap (making the PDF takes a moment).
 */
export function useFileExport() {
  const [busy, setBusy] = useState(false)
  const [ready, setReady] = useState<ExportFile | null>(null)

  /** announce: show "Pravim…" (for exports started from a menu) */
  async function run(make: () => Promise<ExportFile>, announce = false) {
    if (busy) return
    setBusy(true)
    if (announce) showToast(t('export.working'))
    try {
      const file = await make()
      if (canShareFile(file)) setReady(file)
      else {
        download(file)
        showToast(t('export.downloaded', { name: file.filename }))
      }
    } catch (e) {
      console.error(e)
      showToast(t('export.failed'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const dialog = (
    <Dialog
      open={ready !== null}
      onClose={() => setReady(null)}
      title={t('export.ready')}
      size="sm"
      footer={
        ready && (
          <>
            <Button
              variant="secondary"
              onClick={() => {
                download(ready)
                setReady(null)
              }}
            >
              <Download className="size-4" aria-hidden="true" />
              {t('export.download')}
            </Button>
            <Button
              onClick={() => {
                share(ready)
                  .then(() => setReady(null))
                  .catch(() => showToast(t('export.failed'), 'error'))
              }}
            >
              <Share2 className="size-4" aria-hidden="true" />
              {t('export.share')}
            </Button>
          </>
        )
      }
    >
      <p className="text-sm break-all">{ready?.filename}</p>
    </Dialog>
  )

  return { run, busy, dialog }
}
