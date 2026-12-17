import { supabase } from '@/lib/supabase'
import { AppError, toAppError } from '@/lib/errors'

/** The Supabase client, or an AppError in local preview mode. */
export function db() {
  if (!supabase) throw new AppError('errors.noDatabase')
  return supabase
}

/** Runs a Supabase call and converts any failure into an AppError. */
export async function run<T>(call: () => PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  try {
    const { data, error } = await call()
    if (error) throw error
    return data
  } catch (error) {
    throw toAppError(error)
  }
}
