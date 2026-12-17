import { useEffect } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { t } from '@/i18n'
import { Button } from '@/ui/Button'

/** Asks before activating a new app version, so unsaved work is never reloaded away. */
export function PwaUpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW()

  // "ready to work offline" is informational: hide it by itself
  useEffect(() => {
    if (!offlineReady) return
    const timer = window.setTimeout(() => setOfflineReady(false), 5000)
    return () => window.clearTimeout(timer)
  }, [offlineReady, setOfflineReady])

  if (!needRefresh && !offlineReady) return null

  const close = () => {
    setNeedRefresh(false)
    setOfflineReady(false)
  }

  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-md items-center gap-3 rounded-xl border border-border bg-surface p-3 shadow-lg lg:bottom-20"
    >
      <p className="flex-1 text-sm">{needRefresh ? t('system.updateAvailable') : t('system.offlineReady')}</p>
      {needRefresh && (
        <Button size="sm" onClick={() => void updateServiceWorker(true)}>
          {t('system.updateNow')}
        </Button>
      )}
      <Button size="sm" variant="ghost" onClick={close}>
        {t('system.dismiss')}
      </Button>
    </div>
  )
}
