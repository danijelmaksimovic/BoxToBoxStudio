// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'
import { defaultLegendPayload } from '@/domain/legend/defaultLegend'
import { createBoardDocument } from '@/domain/board/document'
import { createTestDb, type TestDb } from './harness'

const ALICE = '00000000-0000-0000-0000-0000000000a1'
const BOB = '00000000-0000-0000-0000-0000000000b2'

let t: TestDb

async function q<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
  return (await t.db.query<T>(sql, params)).rows
}

/** Alice's legend, one symbol id and a library exercise. */
async function setup() {
  return t.as(ALICE, async () => {
    const [legend] = await q<{ id: string }>('select public.bootstrap_legends($1::jsonb) as id', [JSON.stringify(defaultLegendPayload())])
    const [symbol] = await q<{ id: string }>('select id from legend_symbols order by sort_order limit 1')
    const [exercise] = await q<{ id: string }>("select public.create_exercise('Rondo', null, $1, $2::jsonb) as id", [
      legend!.id,
      JSON.stringify(createBoardDocument('half')),
    ])
    const [session] = await q<{ id: string }>("insert into training_sessions (title, session_date) values ('Utorak', '2026-12-22') returning id")
    return { legendId: legend!.id, symbolId: symbol!.id, exerciseId: exercise!.id, sessionId: session!.id }
  })
}

function snapshot(legendId: string, symbolId?: string, title = 'Rondo') {
  const document = createBoardDocument('half')
  if (symbolId)
    document.elements.push({
      id: 'el-1',
      kind: 'symbol',
      symbolRef: { legendId, symbolId },
      appearance: { name: 'X', shape: 'circle', fillColor: '#FFFFFF', strokeColor: '#000000', lineStyle: null, strokeWidth: 1, label: null, number: null, size: 2, svgMarkup: null },
      x: 10,
      y: 10,
      rotation: 0,
      scale: 1,
    })
  return JSON.stringify({ schemaVersion: 1, fields: { title }, legendId, document })
}

async function addItem(sessionId: string, snap: string, source: string | null = null, duration: number | null = 10) {
  const [row] = await q<{ id: string; position: number }>(
    'insert into session_exercises (session_id, source_exercise_id, snapshot, duration_min) values ($1, $2, $3::jsonb, $4) returning id, position',
    [sessionId, source, snap, duration],
  )
  return row!
}

beforeEach(async () => {
  t = await createTestDb()
  await t.createUser(ALICE)
  await t.createUser(BOB)
})

describe('training sessions', () => {
  it('appends items, reorders them and rejects invalid snapshots', async () => {
    const { legendId, exerciseId, sessionId } = await setup()
    await t.as(ALICE, async () => {
      const a = await addItem(sessionId, snapshot(legendId), exerciseId)
      const b = await addItem(sessionId, snapshot(legendId, undefined, 'Završnica'))
      const c = await addItem(sessionId, snapshot(legendId, undefined, 'Igra'), null, null)
      expect([a.position, b.position, c.position]).toEqual([0, 1, 2])

      await q('select public.reorder_session_items($1, $2::uuid[])', [sessionId, [c.id, a.id, b.id]])
      const order = await q<{ title: string }>("select snapshot->'fields'->>'title' as title from session_exercises where session_id = $1 order by position", [sessionId])
      expect(order.map((r) => r.title)).toEqual(['Igra', 'Rondo', 'Završnica'])
      await expect(q('select public.reorder_session_items($1, $2::uuid[])', [sessionId, [c.id, a.id]])).rejects.toThrow(/invalid_order/)
      await expect(q('select public.reorder_session_items($1, $2::uuid[])', [sessionId, [c.id, a.id, a.id]])).rejects.toThrow(/invalid_order/)

      await expect(addItem(sessionId, JSON.stringify({ schemaVersion: 1, fields: { title: '' }, legendId, document: createBoardDocument() }))).rejects.toThrow(
        /invalid_snapshot/,
      )
      await expect(addItem(sessionId, JSON.stringify({ schemaVersion: 1, fields: { title: 'x' }, legendId, document: { elements: [] } }))).rejects.toThrow(
        /invalid_snapshot/,
      )
      await expect(q('update session_exercises set duration_min = 0 where id = $1', [a.id])).rejects.toThrow(/check/)
      await expect(q("update training_sessions set title = ' ' where id = $1", [sessionId])).rejects.toThrow(/check/)
    })
  })

  it('keeps the snapshot when the library exercise is deleted', async () => {
    const { legendId, exerciseId, sessionId } = await setup()
    await t.as(ALICE, async () => {
      const item = await addItem(sessionId, snapshot(legendId), exerciseId)
      await q('select public.delete_exercise($1)', [exerciseId])
      const [row] = await q<{ source: string; title: string; deleted: boolean }>(
        `select i.source_exercise_id as source, i.snapshot->'fields'->>'title' as title, e.deleted_at is not null as deleted
         from session_exercises i join exercises e on e.id = i.source_exercise_id where i.id = $1`,
        [item.id],
      )
      expect(row).toEqual({ source: exerciseId, title: 'Rondo', deleted: true })
    })
  })

  it('duplicates a session with all items', async () => {
    const { legendId, sessionId } = await setup()
    await t.as(ALICE, async () => {
      await addItem(sessionId, snapshot(legendId))
      await addItem(sessionId, snapshot(legendId, undefined, 'Igra'), null, 25)
      await q("update session_exercises set session_notes = 'kratko' where position = 0")
      const [copy] = await q<{ id: string }>("select public.duplicate_training_session($1, 'Utorak (kopija)') as id", [sessionId])
      const items = await q<{ title: string; duration_min: number; session_notes: string }>(
        "select snapshot->'fields'->>'title' as title, duration_min, session_notes from session_exercises where session_id = $1 order by position",
        [copy!.id],
      )
      expect(items).toEqual([
        { title: 'Rondo', duration_min: 10, session_notes: 'kratko' },
        { title: 'Igra', duration_min: 25, session_notes: '' },
      ])
      expect(await q('select session_date::text as d from training_sessions where id = $1', [copy!.id])).toEqual([{ d: '2026-12-22' }])
    })
  })

  it('counts symbols used in session items, except in deleted sessions', async () => {
    const { legendId, symbolId, sessionId } = await setup()
    await t.as(ALICE, async () => {
      await addItem(sessionId, snapshot(legendId, symbolId))
      const usage = async () => (await q<{ n: number }>('select usage_count as n from public.legend_symbol_usage($1::uuid[])', [[symbolId]]))[0]!.n
      expect(await usage()).toBe(1)
      await q('update training_sessions set deleted_at = now() where id = $1', [sessionId])
      expect(await usage()).toBe(0)
    })
  })

  it('keeps sessions private to their owner', async () => {
    const { legendId, exerciseId, sessionId } = await setup()
    await t.as(ALICE, () => addItem(sessionId, snapshot(legendId)))
    await t.as(BOB, async () => {
      expect(await q('select * from training_sessions')).toEqual([])
      expect(await q('select * from session_exercises')).toEqual([])
      await expect(addItem(sessionId, snapshot(legendId))).rejects.toThrow(/session_not_found/)
      await expect(q("select public.duplicate_training_session($1, 'x')", [sessionId])).rejects.toThrow(/session_not_found/)
      const [own] = await q<{ id: string }>("insert into training_sessions (title) values ('Moj') returning id")
      await expect(addItem(own!.id, snapshot(legendId), exerciseId)).rejects.toThrow(/exercise_not_found/)
    })
    await expect(t.as(null, () => q('select * from training_sessions'))).rejects.toThrow(/permission denied/)
  })
})
