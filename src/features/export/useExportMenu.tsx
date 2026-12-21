import { FileDown, Printer } from 'lucide-react'
import { t } from '@/i18n'
import type { SessionDetail } from '@/domain/session/types'
import type { MenuItem } from '@/ui/Menu'
import type { ExerciseExport } from './facts'
import { ExercisePrint, SessionPrint } from './print'
import { printNode } from './printStore'
import { useFileExport } from './useFileExport'

/** "Preuzmi PDF" and "Štampaj" for an exercise (current, unsaved state included). */
export function useExerciseExport(current: () => ExerciseExport) {
  const { run, dialog } = useFileExport()
  const items: MenuItem[] = [
    { label: t('export.pdf'), icon: <FileDown className="size-4" />, onSelect: () => void run(async () => (await import('./pdf')).exercisePdf(current()), true) },
    { label: t('export.print'), icon: <Printer className="size-4" />, onSelect: () => printNode(<ExercisePrint e={current()} />) },
  ]
  return { items, dialog }
}

/** "Preuzmi PDF" and "Štampaj" for a training session. */
export function useSessionExport(current: () => SessionDetail, categoryName: (id: string | null) => string | null) {
  const { run, dialog } = useFileExport()
  const items: MenuItem[] = [
    { label: t('export.pdf'), icon: <FileDown className="size-4" />, onSelect: () => void run(async () => (await import('./pdf')).sessionPdf(current(), categoryName), true) },
    { label: t('export.print'), icon: <Printer className="size-4" />, onSelect: () => printNode(<SessionPrint session={current()} categoryName={categoryName} />) },
  ]
  return { items, dialog }
}
