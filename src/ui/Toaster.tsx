import { CheckCircle2, AlertTriangle, X } from 'lucide-react'
import { t } from '@/i18n'
import { cn } from '@/lib/cn'
import { dismissToast, useToasts } from './toast'

export function Toaster() {
  const toasts = useToasts()
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-4 top-[calc(4rem+env(safe-area-inset-top))] z-50 mx-auto flex max-w-md flex-col gap-2 lg:top-6"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role={toast.tone === 'error' ? 'alert' : 'status'}
          className={cn(
            'pointer-events-auto flex items-start gap-3 rounded-xl border bg-surface p-3 text-sm shadow-lg',
            toast.tone === 'error' ? 'border-danger' : 'border-border',
          )}
        >
          {toast.tone === 'error' ? (
            <AlertTriangle className="mt-0.5 size-5 shrink-0 text-danger" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden="true" />
          )}
          <p className="flex-1">{toast.message}</p>
          <button type="button" aria-label={t('common.close')} onClick={() => dismissToast(toast.id)} className="text-muted">
            <X className="size-4" />
          </button>
        </div>
      ))}
    </div>
  )
}
