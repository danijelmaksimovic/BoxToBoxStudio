import { useState, type ChangeEvent } from 'react'
import { useNavigate } from 'react-router'
import { t } from '@/i18n'
import { parseLegendFile } from '@/domain/legend/exchange'
import { describeIssue } from './importIssues'
import { Dialog } from '@/ui/Dialog'
import { Spinner } from '@/ui/Spinner'
import { useImportLegend } from './queries'

export function ImportLegendDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [issues, setIssues] = useState<string[]>([])
  const importLegend = useImportLegend()
  const navigate = useNavigate()

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const text = await file.text()
    const result = parseLegendFile(text)
    if (!result.ok) {
      let raw: { symbols?: { name?: string }[]; categories?: { name?: string }[] } = {}
      try {
        raw = JSON.parse(text)
      } catch {
        // not JSON – no names to show
      }
      const names = {
        symbols: (raw.symbols ?? []).map((s) => (typeof s?.name === 'string' ? s.name : '')),
        categories: (raw.categories ?? []).map((c) => (typeof c?.name === 'string' ? c.name : '')),
      }
      setIssues(result.issues.map((issue) => describeIssue(issue, names)))
      return
    }
    setIssues([])
    try {
      const id = await importLegend.mutateAsync(result.payload)
      onClose()
      navigate(`/legends/${id}`)
    } catch {
      // toast shown
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={t('import.title')} size="sm">
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted">{t('import.hint')}</p>
        {importLegend.isPending ? (
          <Spinner />
        ) : (
          <label className="inline-flex h-11 w-fit cursor-pointer items-center rounded-lg bg-accent px-4 text-sm font-medium text-accent-fg hover:bg-accent-hover">
            {t('import.chooseFile')}
            <input type="file" accept=".json,application/json" onChange={onFile} className="sr-only" />
          </label>
        )}
        {issues.length > 0 && (
          <div role="alert" className="rounded-lg border border-danger p-3 text-sm">
            <p className="mb-2 font-medium text-danger">{t('import.errorsTitle')}</p>
            <ul className="list-disc space-y-1 pl-5">
              {issues.map((issue) => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Dialog>
  )
}
