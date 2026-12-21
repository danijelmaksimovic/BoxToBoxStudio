// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest'
import { createTestDb, type TestDb } from './harness'

/**
 * Catalog-level security audit of all migrations together: a new table, function or policy
 * that forgets RLS, grants or the owner check fails here, not in production.
 */
let t: TestDb
const rows = async <T = Record<string, unknown>>(sql: string) => (await t.db.query<T>(sql)).rows
const names = async (sql: string) => (await rows<{ name: string }>(sql)).map((r) => r.name).sort()

beforeAll(async () => {
  t = await createTestDb()
})

describe('database security audit', () => {
  it('every table has row level security and an owner policy', async () => {
    const tables = await names(`select relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace where nspname = 'public' and relkind = 'r'`)
    expect(tables.length).toBeGreaterThanOrEqual(9)
    expect(await names(`select relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace where nspname = 'public' and relkind = 'r' and not relrowsecurity`)).toEqual([])
    expect(await names(`select distinct tablename as name from pg_policies where schemaname = 'public'`)).toEqual(tables)
  })

  it('policies are only for signed-in users and always check the owner', async () => {
    const policies = await rows<{ tablename: string; roles: string; qual: string; with_check: string | null }>(
      `select tablename, roles::text, qual, with_check from pg_policies where schemaname = 'public'`,
    )
    for (const p of policies) {
      expect(p.roles, p.tablename).toBe('{authenticated}')
      expect(p.qual, p.tablename).toContain('auth.uid()')
      if (p.with_check) expect(p.with_check, p.tablename).toContain('auth.uid()')
    }
  })

  it('anonymous visitors cannot touch any table or call any function', async () => {
    expect(
      await names(`select relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace where nspname = 'public' and relkind in ('r', 'v', 'm')
        and (has_table_privilege('anon', c.oid, 'select') or has_table_privilege('anon', c.oid, 'insert') or has_table_privilege('anon', c.oid, 'update') or has_table_privilege('anon', c.oid, 'delete'))`),
    ).toEqual([])
    // trigger functions cannot be called directly, whoever may "execute" them
    expect(
      await names(`select proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace where nspname = 'public'
        and prorettype <> 'trigger'::regtype and has_function_privilege('anon', p.oid, 'execute')`),
    ).toEqual([])
  })

  it('functions run with the caller rights and a fixed search_path', async () => {
    expect(await names(`select proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace where nspname = 'public' and prosecdef`)).toEqual([])
    expect(
      await names(`select proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace where nspname = 'public'
        and not exists (select 1 from unnest(coalesce(proconfig, '{}')) c where c like 'search_path=%')`),
    ).toEqual([])
  })

  it('image storage is private and limited to images up to 10 MB', async () => {
    const [bucket] = await rows<{ public: boolean; file_size_limit: string; allowed_mime_types: string[] }>(`select * from storage.buckets where id = 'attachments'`)
    expect(bucket).toMatchObject({ public: false, allowed_mime_types: ['image/jpeg', 'image/png', 'image/webp'] })
    expect(Number(bucket!.file_size_limit)).toBe(10 * 1024 * 1024)
    const policies = await rows<{ roles: string; qual: string | null; with_check: string | null }>(`select roles::text, qual, with_check from pg_policies where schemaname = 'storage'`)
    expect(policies).toHaveLength(4)
    for (const p of policies) {
      expect(p.roles).toBe('{authenticated}')
      expect(`${p.qual ?? ''} ${p.with_check ?? ''}`).toContain('auth.uid()')
    }
  })

  it('deleting a user removes all of their data', async () => {
    const missing = await names(`select relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace where nspname = 'public' and relkind = 'r'
      and exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'owner_id')
      and not exists (select 1 from pg_constraint k where k.conrelid = c.oid and k.contype = 'f' and k.confrelid = 'auth.users'::regclass and k.confdeltype = 'c')`)
    expect(missing).toEqual([])
  })
})
