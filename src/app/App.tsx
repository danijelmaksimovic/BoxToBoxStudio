import { useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from '@/ui/Toaster'
import { RouterProvider } from 'react-router'
import { AuthProvider } from './auth/AuthProvider'
import { PrintHost } from '@/features/export/print'
import { OfflineBanner, OfflineCache } from './pwa/OfflineCache'
import { PwaUpdatePrompt } from './pwa/PwaUpdatePrompt'
import { createAppRouter } from './router'
import { ThemeProvider } from './theme/ThemeProvider'

export function App() {
  const [router] = useState(createAppRouter)
  const [queryClient] = useState(
    // gcTime: loaded data stays (and is kept on the device) for a week, for reading without internet
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, gcTime: 7 * 24 * 60 * 60 * 1000, retry: 1, refetchOnWindowFocus: false } } }),
  )
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <OfflineCache />
          <OfflineBanner />
          <RouterProvider router={router} />
          <PwaUpdatePrompt />
          <Toaster />
          <PrintHost />
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  )
}
