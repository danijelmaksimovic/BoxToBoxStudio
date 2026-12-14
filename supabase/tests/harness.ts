import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'

/**
 * Local Postgres (PGlite, in-process) with a minimal stand-in for Supabase's `auth` schema and roles,
 * so migrations, constraints, triggers and RLS can be tested without Docker or a cloud project.
 */
const SUPABASE_STUB = `
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create role anon nologin;
  create role authenticated nologin;
  grant usage on schema public, auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
`

const migrationsDir = join(import.meta.dirname, '..', 'migrations')

export async function createTestDb() {
  const db = new PGlite()
  await db.exec(SUPABASE_STUB)
  for (const file of readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(join(migrationsDir, file), 'utf8'))
  }

  /** Runs statements as an authenticated user (or anon when userId is null). */
  async function as<T>(userId: string | null, fn: () => Promise<T>): Promise<T> {
    await db.exec(`set role ${userId ? 'authenticated' : 'anon'}`)
    await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [userId ?? ''])
    try {
      return await fn()
    } finally {
      await db.exec('reset role')
      await db.query(`select set_config('request.jwt.claim.sub', '', false)`)
    }
  }

  async function createUser(id: string) {
    await db.query('insert into auth.users (id) values ($1)', [id])
    return id
  }

  return { db, as, createUser }
}

export type TestDb = Awaited<ReturnType<typeof createTestDb>>
