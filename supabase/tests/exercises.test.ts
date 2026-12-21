// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'
import { defaultLegendPayload } from '@/domain/legend/defaultLegend'
import { createBoardDocument } from '@/domain/board/document'
import { SYSTEM_CATEGORIES } from '@/domain/exercise/types'
import { createTestDb, type TestDb } from './harness'

const ALICE = '00000000-0000-0000-0000-0000000000a1'
const BOB = '00000000-0000-0000-0000-0000000000b2'

let t: TestDb

async function q<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
  return (await t.db.query<T>(sql, params)).rows
}

async function createExercise(user: string, title = 'Rondo 4v2') {
  return t.as(user, async () => {
    const [legend] = await q<{ id: string }>('select public.bootstrap_legends($1::jsonb) as id', [JSON.stringify(defaultLegendPayload())])
    const [category] = await q<{ id: string }>("select id from exercise_categories where system_key = 'rondo'")
    const [row] = await q<{ id: string }>('select public.create_exercise($1, $2, $3, $4::jsonb) as id', [
      title,
      category!.id,
      legend!.id,
      JSON.stringify(createBoardDocument('half')),
    ])
    return row!.id
  })
}

const path = (owner: string, exercise: string, file = '00000000-0000-0000-0000-00000000f001') => `${owner}/${exercise}/${file}.jpg`

beforeEach(async () => {
  t = await createTestDb()
  await t.createUser(ALICE)
  await t.createUser(BOB)
})

describe('exercises', () => {
  it('creates an exercise with its own board, hidden from the standalone boards', async () => {
    const id = await createExercise(ALICE)
    await t.as(ALICE, async () => {
      const cats = await q<{ system_key: string; name: string }>('select system_key, name from exercise_categories order by sort_order')
      expect(cats.map((c) => [c.system_key, c.name])).toEqual(SYSTEM_CATEGORIES.map(([k, n]) => [k, n]))
      const [ex] = await q<{ title: string; kind: string; board_title: string }>(
        'select e.title, b.kind, b.title as board_title from exercises e join boards b on b.id = e.board_id where e.id = $1',
        [id],
      )
      expect(ex).toEqual({ title: 'Rondo 4v2', kind: 'exercise', board_title: 'Rondo 4v2' })
      expect(await q("select count(*)::int as n from boards where kind = 'standalone'")).toEqual([{ n: 0 }])
    })
    await expect(t.as(null, () => q('select * from exercises'))).rejects.toThrow(/permission denied/)
    await expect(t.as(null, () => q('select * from exercise_categories'))).rejects.toThrow(/permission denied/)
  })

  it('validates fields and normalizes tags', async () => {
    const id = await createExercise(ALICE)
    await t.as(ALICE, async () => {
      await q("update exercises set tags = array['Rondo', 'rondo', 'Pritisak'], equipment = array['Lopte', 'Čunjevi'] where id = $1", [id])
      expect(await q<{ tags: string[] }>('select tags from exercises where id = $1', [id])).toEqual([{ tags: ['pritisak', 'rondo'] }])
      await expect(q('update exercises set players_min = 10, players_max = 4 where id = $1', [id])).rejects.toThrow(/check/)
      await expect(q('update exercises set duration_min = 0 where id = $1', [id])).rejects.toThrow(/check/)
      await expect(q("update exercises set equipment = array[' Lopte'] where id = $1", [id])).rejects.toThrow(/check/)
      await expect(q("update exercises set title = '  ' where id = $1", [id])).rejects.toThrow(/check/)
      await expect(q('update exercises set objective = $2 where id = $1', [id, 'x'.repeat(5001)])).rejects.toThrow(/check/)
    })
  })

  it('duplicates with a copied board and soft-deletes exercise and board together', async () => {
    const id = await createExercise(ALICE)
    await t.as(ALICE, async () => {
      await q("update exercises set duration_min = 15, tags = array['rondo'] where id = $1", [id])
      const [copy] = await q<{ id: string }>("select public.duplicate_exercise($1, 'Rondo (kopija)') as id", [id])
      const rows = await q<{ title: string; duration_min: number; tags: string[]; board_id: string }>(
        'select title, duration_min, tags, board_id from exercises order by title = $$Rondo 4v2$$',
      )
      expect(rows.map((r) => [r.title, r.duration_min, r.tags])).toEqual([
        ['Rondo (kopija)', 15, ['rondo']],
        ['Rondo 4v2', 15, ['rondo']],
      ])
      expect(new Set(rows.map((r) => r.board_id)).size).toBe(2)

      await q('select public.delete_exercise($1)', [copy!.id])
      expect(await q('select count(*)::int as n from exercises where deleted_at is null')).toEqual([{ n: 1 }])
      expect(await q('select count(*)::int as n from boards where deleted_at is null')).toEqual([{ n: 1 }])
      await expect(q('select public.delete_exercise($1)', [copy!.id])).rejects.toThrow(/exercise_not_found/)
    })
  })

  it('keeps exercises private to their owner', async () => {
    const id = await createExercise(ALICE)
    await t.as(BOB, async () => {
      expect(await q('select * from exercises')).toEqual([])
      await q("update exercises set title = 'hack' where id = $1", [id])
      await expect(q("select public.duplicate_exercise($1, 'x')", [id])).rejects.toThrow(/exercise_not_found/)
      await expect(q('select public.delete_exercise($1)', [id])).rejects.toThrow(/exercise_not_found/)
    })
    const [{ board_id }] = (await q<{ board_id: string }>('select board_id from exercises')) as [{ board_id: string }]
    await t.as(BOB, async () => {
      // a board of someone else cannot be attached
      await expect(q("insert into exercises (title, board_id) values ('x', $1)", [board_id])).rejects.toThrow(/board_not_found/)
    })
    const [cat] = await t.as(ALICE, () => q<{ id: string }>("insert into exercise_categories (owner_id, name) values ($1, 'Moja') returning id", [ALICE]))
    // Alice's own category is invisible for Bob
    await t.as(BOB, async () => {
      expect(await q('select count(*)::int as n from exercise_categories')).toEqual([{ n: 11 }])
    })
    await t.as(ALICE, async () => {
      expect(await q('select title from exercises')).toEqual([{ title: 'Rondo 4v2' }])
      await q('update exercises set category_id = $2 where id = $1', [id, cat!.id])
    })
    await expect(t.as(ALICE, () => q("insert into exercise_categories (name, system_key) values ('x', 'x')"))).rejects.toThrow()
  })

  it('registers attachments only in the owner folder and protects the files', async () => {
    const id = await createExercise(ALICE)
    await t.as(ALICE, async () => {
      await q("insert into storage.objects (bucket_id, name) values ('attachments', $1)", [path(ALICE, id)])
      await q("insert into exercise_attachments (exercise_id, storage_path, mime_type, size_bytes) values ($1, $2, 'image/jpeg', 1000)", [id, path(ALICE, id)])
      await expect(
        q("insert into exercise_attachments (exercise_id, storage_path, mime_type, size_bytes) values ($1, $2, 'image/jpeg', 1000)", [
          id,
          path(BOB, id, '00000000-0000-0000-0000-00000000f002'),
        ]),
      ).rejects.toThrow(/invalid_attachment_path/)
      await expect(
        q("insert into exercise_attachments (exercise_id, storage_path, mime_type, size_bytes) values ($1, $2, 'image/gif', 1000)", [
          id,
          path(ALICE, id, '00000000-0000-0000-0000-00000000f003'),
        ]),
      ).rejects.toThrow(/check/)
      await expect(
        q("insert into exercise_attachments (exercise_id, storage_path, mime_type, size_bytes) values ($1, $2, 'image/png', 20000000)", [
          id,
          path(ALICE, id, '00000000-0000-0000-0000-00000000f004'),
        ]),
      ).rejects.toThrow(/check/)
      await expect(q("update exercise_attachments set storage_path = 'x'")).rejects.toThrow(/permission denied/)
    })
    await t.as(BOB, async () => {
      expect(await q('select * from exercise_attachments')).toEqual([])
      expect(await q('select * from storage.objects')).toEqual([])
      await expect(q("insert into storage.objects (bucket_id, name) values ('attachments', $1)", [path(ALICE, id, '00000000-0000-0000-0000-00000000f005')])).rejects.toThrow(
        /row-level security/,
      )
    })
  })
})
