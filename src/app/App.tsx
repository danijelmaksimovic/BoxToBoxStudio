import { useState } from 'react'
import { RouterProvider } from 'react-router'
import { AuthProvider } from './auth/AuthProvider'
import { PwaUpdatePrompt } from './pwa/PwaUpdatePrompt'
import { createAppRouter } from './router'
import { ThemeProvider } from './theme/ThemeProvider'

export function App() {
  const [router] = useState(createAppRouter)
  return (
    <ThemeProvider>
      <AuthProvider>
        <RouterProvider router={router} />
        <PwaUpdatePrompt />
      </AuthProvider>
    </ThemeProvider>
  )
}
