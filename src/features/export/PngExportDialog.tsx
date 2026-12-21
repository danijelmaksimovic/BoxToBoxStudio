import { useState } from 'react'
import { t } from '@/i18n'
import { cn } from '@/lib/cn'
import type { BoardDocument } from '@/domain/board/types'
import { Button } from '@/ui/Button'
import { Dialog } from '@/ui/Dialog'
import { StaticBoard, type BoardBackground } from './boardSvg'
import { fileSlug } from './files'
import { useFileExport } from './useFileExport'

/** Board → PNG with the pitch or with a transparent background (lines only). */
export function PngExportDialog({ open, onClose, document, title }: { open: boolean; onClose: () => void; document: () => BoardDocument; title: string }) {
  const [background, setBackground] = useState<BoardBackground>('pitch')
  const { run, busy, dialog } = useFileExport()
  const doc = open ? document() : null
  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        title={t('export.png')}
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button
              disabled={busy || !doc}
              onClick={() =>
                doc &&
                void run(async () => {
                  const { boardPng } = await import('./png')
                  return { blob: await boardPng(doc, background), filename: `tabla-${fileSlug(title)}.png` }
                }).then(onClose)
              }
            >
              {busy ? t('export.working') : t('export.makePng')}
            </Button>
          </>
        }
      >
        <fieldset className="mb-4">
          <legend className="mb-1.5 text-sm font-medium">{t('export.background')}</legend>
          <div className="flex flex-wrap gap-1.5">
            {(['pitch', 'transparent'] as const).map((b) => (
              <button
                key={b}
                type="button"
                aria-pressed={background === b}
                onClick={() => setBackground(b)}
                className={cn('h-10 rounded-lg border px-3 text-sm', background === b ? 'border-accent bg-accent-soft font-medium text-accent' : 'border-border hover:bg-surface-2')}
              >
                {t(b === 'pitch' ? 'export.withPitch' : 'export.transparent')}
              </button>
            ))}
          </div>
        </fieldset>
        {doc && (
          <div className={cn('overflow-hidden rounded-lg border border-border', background === 'transparent' && 'bg-[repeating-conic-gradient(#e2e8f0_0_25%,#fff_0_50%)] bg-[length:16px_16px]')}>
            <StaticBoard document={doc} background={background} className="block max-h-72 w-full" />
          </div>
        )}
      </Dialog>
      {dialog}
    </>
  )
}
