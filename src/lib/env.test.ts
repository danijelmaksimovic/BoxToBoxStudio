import { describe, expect, it, vi } from 'vitest'
import { readSupabaseConfig } from './env'

describe('readSupabaseConfig', () => {
  it('returns null when nothing is configured', () => {
    expect(readSupabaseConfig({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' })).toBeNull()
  })

  it('returns the config when both values are valid', () => {
    const key = 'x'.repeat(40)
    expect(
      readSupabaseConfig({ VITE_SUPABASE_URL: 'https://abc.supabase.co', VITE_SUPABASE_ANON_KEY: key }),
    ).toEqual({ url: 'https://abc.supabase.co', anonKey: key })
  })

  it('rejects an invalid URL', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(readSupabaseConfig({ VITE_SUPABASE_URL: 'not-a-url', VITE_SUPABASE_ANON_KEY: 'x'.repeat(40) })).toBeNull()
    expect(spy).toHaveBeenCalled()
    spy.mockRestore()
  })
})
