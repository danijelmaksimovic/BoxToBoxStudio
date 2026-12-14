import { createBrowserRouter, type RouteObject } from 'react-router'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { ModulePlaceholder } from '@/features/placeholder/ModulePlaceholder'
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
          { index: true, element: <DashboardPage /> },
          {
            path: 'sessions',
            element: <ModulePlaceholder title="nav.sessions" description="placeholder.sessions" phase={5} />,
          },
          {
            path: 'exercises',
            element: <ModulePlaceholder title="nav.exercises" description="placeholder.exercises" phase={4} />,
          },
          {
            path: 'board',
            element: <ModulePlaceholder title="nav.board" description="placeholder.board" phase={3} />,
          },
          // feature modules are code-split: loaded on first visit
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
    ],
  },
]

export const createAppRouter = () => createBrowserRouter(routes)
