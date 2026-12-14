import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { readSupabaseConfig } from './env'

const config = readSupabaseConfig(import.meta.env)

/** Supabase client, or null in local preview mode (no environment variables set). */
export const supabase: SupabaseClient | null = config
  ? createClient(config.url, config.anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    })
  : null
