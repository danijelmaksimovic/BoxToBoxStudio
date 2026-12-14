import { z } from 'zod'

const emptyToUndefined = (value: unknown) => (value === '' ? undefined : value)

const envSchema = z.object({
  VITE_SUPABASE_URL: z.preprocess(emptyToUndefined, z.url().optional()),
  VITE_SUPABASE_ANON_KEY: z.preprocess(emptyToUndefined, z.string().min(20).optional()),
})

export type SupabaseConfig = { url: string; anonKey: string }

/** Returns the Supabase config, or null when the app runs without a database (local preview). */
export function readSupabaseConfig(source: Record<string, unknown>): SupabaseConfig | null {
  const parsed = envSchema.safeParse(source)
  if (!parsed.success) {
    console.error('BOX TO BOX: invalid Supabase environment variables', z.treeifyError(parsed.error))
    return null
  }
  const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: anonKey } = parsed.data
  if (url && anonKey) return { url, anonKey }
  if (url || anonKey) console.error('BOX TO BOX: set both VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY')
  return null
}
