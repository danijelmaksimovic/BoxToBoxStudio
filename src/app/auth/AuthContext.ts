import { createContext } from 'react'
import type { AuthError, Session } from '@supabase/supabase-js'
import type { MessageKey } from '@/i18n'

/** `local` = no Supabase configured (local preview, no login required). */
export type AuthStatus = 'local' | 'loading' | 'signedIn' | 'signedOut'

export type AuthContextValue = {
  status: AuthStatus
  session: Session | null
  signIn: (email: string, password: string) => Promise<MessageKey | null>
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function mapAuthError(error: AuthError): MessageKey {
  if (error.code === 'invalid_credentials') return 'auth.invalidCredentials'
  if (error.name === 'AuthRetryableFetchError' || error.status === 0) return 'auth.networkError'
  return 'auth.genericError'
}
