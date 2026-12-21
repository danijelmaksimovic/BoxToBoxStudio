import { useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister'
import { persistQueryClient } from '@tanstack/react-query-persist-client'
import { t } from '@/i18n'
import { idbStorage } from '@/lib/idbStorage'
import { useOnline } from '@/lib/useOnline'
import { useAuth } from '../auth/useAuth'

const OFFLINE_MAX_AGE = 7 * 24 * 60 * 60 * 1000
const persister = typeof indexedDB === 'undefined' ? null : createAsyncStoragePersister({ storage: idbStorage, key: 'btb.queries', throttleTime: 2000 })

/**
 * Keeps a copy of the loaded data (legends, boards, exercises, sessions) on the device, so it can be read
 * without internet. Per user: another account never sees it, and signing out deletes it.
 */
export function OfflineCache() {
  const client = useQueryClient()
  const { status, session } = useAuth()
  const userId = session?.user.id ?? null
  const wasSignedIn = useRef(false)

  useEffect(() => {
    if (!persister) return
    if (status === 'signedIn' && userId) {
      wasSignedIn.current = true
      const [unsubscribe] = persistQueryClient({
        queryClient: client,
        persister,
        maxAge: OFFLINE_MAX_AGE,
        buster: userId,
        dehydrateOptions: {
          // signed image links expire, everything else is plain data
          shouldDehydrateQuery: (q) => q.state.status === 'success' && !q.queryKey.includes('urls'),
        },
      })
      return unsubscribe
    }
    if (status === 'signedOut' && wasSignedIn.current) {
      wasSignedIn.current = false
      client.clear()
      void persister.removeClient()
    }
  }, [client, status, userId])

  return null
}

/** Shown while the device has no internet. */
export function OfflineBanner() {
  const online = useOnline()
  if (online) return null
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 top-[calc(0.5rem+env(safe-area-inset-top))] z-50 flex justify-center px-4">
      <p className="rounded-full bg-warning px-4 py-1.5 text-center text-sm font-medium text-black shadow-lg">{t('system.offline')}</p>
    </div>
  )
}
