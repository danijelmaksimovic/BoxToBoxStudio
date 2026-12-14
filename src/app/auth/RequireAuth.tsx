import { Navigate, Outlet, useLocation } from 'react-router'
import { Spinner } from '@/ui/Spinner'
import { useAuth } from './useAuth'

/** Protects app routes. In local preview mode (no Supabase) everything is open. */
export function RequireAuth() {
  const { status } = useAuth()
  const location = useLocation()
  if (status === 'loading') return <Spinner />
  if (status === 'signedOut') return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return <Outlet />
}
