import { createBrowserRouter, type RouteObject } from 'react-router'
import { MorePage } from '@/features/settings/MorePage'
import { SettingsPage } from '@/features/settings/SettingsPage'
import { LoginPage } from './auth/LoginPage'
import { RequireAuth } from './auth/RequireAuth'
import { AppLayout } from './layout/AppLayout'
import { RouteError } from './RouteError'

export const routes: RouteObject[] = [
  { path: '/login', element: <LoginPage />, errorElement: <RouteError /> },
  {
    element: <RequireAuth />,
    errorElement: <RouteError />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { index: true, lazy: async () => ({ Component: (await import('@/features/dashboard/DashboardPage')).DashboardPage }) },
          { path: 'sessions', lazy: async () => ({ Component: (await import('@/features/sessions/SessionsPage')).SessionsPage }) },
          { path: 'sessions/:sessionId', lazy: async () => ({ Component: (await import('@/features/sessions/SessionPage')).SessionPage }) },
          {
            path: 'exercises',
            lazy: async () => ({ Component: (await import('@/features/exercises/ExercisesPage')).ExercisesPage }),
          },
          // feature modules are code-split: loaded on first visit
          { path: 'board', lazy: async () => ({ Component: (await import('@/features/board/BoardsPage')).BoardsPage }) },
          {
            path: 'legends',
            lazy: async () => ({ Component: (await import('@/features/legends/LegendsPage')).LegendsPage }),
          },
          {
            path: 'legends/:legendId',
            lazy: async () => ({ Component: (await import('@/features/legends/LegendEditorPage')).LegendEditorPage }),
          },
          { path: 'settings', element: <SettingsPage /> },
          { path: 'more', element: <MorePage /> },
        ],
      },
      // full-screen editors (no app navigation)
      {
        path: 'board/scratch',
        lazy: async () => ({ Component: (await import('@/features/board/BoardEditorPage')).ScratchBoardPage }),
      },
      {
        path: 'sessions/:sessionId/items/:itemId',
        lazy: async () => ({ Component: (await import('@/features/sessions/SessionItemEditorPage')).SessionItemEditorPage }),
      },
      {
        path: 'exercises/scratch',
        lazy: async () => ({ Component: (await import('@/features/exercises/ExerciseEditorPage')).ScratchExercisePage }),
      },
      {
        path: 'exercises/:exerciseId',
        lazy: async () => ({ Component: (await import('@/features/exercises/ExerciseEditorPage')).ExerciseEditorPage }),
      },
      {
        path: 'board/:boardId',
        lazy: async () => ({ Component: (await import('@/features/board/BoardEditorPage')).BoardEditorPage }),
      },
    ],
  },
]

export const createAppRouter = () => createBrowserRouter(routes)
