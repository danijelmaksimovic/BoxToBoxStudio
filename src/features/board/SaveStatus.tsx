import { AlertCircle, Check, Loader2 } from 'lucide-react'
import { t } from '@/i18n'
import { cn } from '@/lib/cn'
import type { SaveState } from './useAutosave'

/** Autosave indicator for editor headers; a failed save can be retried by tapping it. */
export function SaveStatus({ state, onRetry }: { state: SaveState; onRetry: () => void }) {
  const label = { saved: t('board.saved'), pending: t('board.unsaved'), saving: t('board.saving'), error: t('board.saveError'), invalid: t('board.invalid') }[state]
  const icon =
    state === 'saving' ? (
      <Loader2 className="size-4 animate-spin" />
    ) : state === 'error' || state === 'invalid' ? (
      <AlertCircle className="size-4" />
    ) : state === 'saved' ? (
      <Check className="size-4" />
    ) : (
      <span className="size-2 rounded-full bg-warning" />
    )
  return (
    <button
      type="button"
      role="status"
      title={label}
      disabled={state !== 'error'}
      onClick={onRetry}
      className={cn(
        'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs',
        state === 'error' ? 'text-danger hover:bg-surface-2' : state === 'invalid' ? 'text-warning' : 'text-muted',
      )}
    >
      {icon}
      <span className="hidden sm:inline">{label}</span>
    </button>
  )
}
