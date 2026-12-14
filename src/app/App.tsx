import { useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from '@/ui/Toaster'
import { RouterProvider } from 'react-router'
import { AuthProvider } from './auth/AuthProvider'
import { PwaUpdatePrompt } from './pwa/PwaUpdatePrompt'
import { createAppRouter } from './router'
import { ThemeProvider } from './theme/ThemeProvider'

export function App() {
  const [router] = useState(createAppRouter)
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } } }),
  )
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <RouterProvider router={router} />
          <PwaUpdatePrompt />
          <Toaster />
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  )
}
