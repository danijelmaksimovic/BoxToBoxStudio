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

/** Alice's default legend id and two of its symbol ids. */
async function setup() {
  return t.as(ALICE, async () => {
    const [legend] = await q<{ id: string }>('select public.bootstrap_legends($1::jsonb) as id', [JSON.stringify(defaultLegendPayload())])
    const symbols = await q<{ id: string }>('select id from legend_symbols order by sort_order limit 2')
    return { legendId: legend!.id, symbolIds: symbols.map((s) => s.id) }
  })
}

function docWith(legendId: string, symbolIds: string[], type: 'full' | 'half' = 'full') {
  const doc = createBoardDocument(type)
  doc.elements = symbolIds.map((symbolId, i) => ({
    id: `el-${i}`,
    kind: 'symbol' as const,
    symbolRef: { legendId, symbolId },
    appearance: { name: 'X', shape: 'circle' as const, fillColor: '#FFFFFF', strokeColor: '#000000', lineStyle: null, strokeWidth: 1, label: null, number: null, size: 2, svgMarkup: null },
    x: 10 + i,
    y: 10,
    rotation: 0,
    scale: 1,
  }))
  return doc
}

async function insertBoard(user: string, legendId: string | null, doc: unknown, title = 'Tabla') {
  return t.as(user, async () => {
    const [row] = await q<{ id: string }>('insert into boards (title, legend_id, document) values ($1, $2, $3::jsonb) returning id', [
      title,
      legendId,
      JSON.stringify(doc),
    ])
    return row!.id
  })
}

beforeEach(async () => {
  t = await createTestDb()
  await t.createUser(ALICE)
  await t.createUser(BOB)
})

describe('boards', () => {
  it('derives pitch type, schema version and used symbols from the document', async () => {
    const { legendId, symbolIds } = await setup()
    const id = await insertBoard(ALICE, legendId, docWith(legendId, [symbolIds[0]!, symbolIds[0]!, symbolIds[1]!], 'half'))
    await t.as(ALICE, async () => {
      const [row] = await q<{ pitch_type: string; schema_version: number; symbol_ids: string[] }>(
        'select pitch_type, schema_version, symbol_ids from boards where id = $1',
        [id],
      )
      expect(row!.pitch_type).toBe('half')
      expect(row!.schema_version).toBe(1)
      expect([...row!.symbol_ids].sort()).toEqual([...symbolIds].sort())
    })
  })

  it('counts symbol usage for the legend delete warning (deleted boards excluded)', async () => {
    const { legendId, symbolIds } = await setup()
    const a = await insertBoard(ALICE, legendId, docWith(legendId, [symbolIds[0]!]))
    await insertBoard(ALICE, legendId, docWith(legendId, symbolIds))
    const usage = () =>
      t.as(ALICE, () => q<{ symbol_id: string; usage_count: number }>('select * from public.legend_symbol_usage($1::uuid[])', [symbolIds]))
    expect((await usage()).map((r) => r.usage_count)).toEqual([2, 1])
    await t.as(ALICE, () => q('update boards set deleted_at = now() where id = $1', [a]))
    expect((await usage()).map((r) => r.usage_count)).toEqual([1, 1])
  })

  it('rejects documents with a wrong structure or too many elements', async () => {
    const { legendId } = await setup()
    await expect(insertBoard(ALICE, legendId, { schemaVersion: 1, pitch: {}, elements: [], animations: [] })).rejects.toThrow(/check|invalid_board_document/)
    const huge = createBoardDocument()
    huge.elements = Array.from({ length: 501 }, (_, i) => ({ id: `t${i}`, kind: 'step' as const, x: 1, y: 1, value: 1, color: '#FFFFFF' }))
    await expect(insertBoard(ALICE, legendId, huge)).rejects.toThrow(/check|invalid_board_document/)
    const badKind = { ...createBoardDocument(), elements: [{ id: 'a', kind: 'robot' }] }
    await expect(insertBoard(ALICE, legendId, badKind)).rejects.toThrow(/check|invalid_board_document/)
    await expect(insertBoard(ALICE, legendId, createBoardDocument(), '  ')).rejects.toThrow(/check|invalid_board_document/)
  })

  it('accepts animations and rejects malformed steps', async () => {
    const { legendId, symbolIds } = await setup()
    const doc = docWith(legendId, symbolIds)
    const step = { id: 's1', durationMs: 1500, transforms: { 'el-0': { x: 20, y: 30, rotation: 0 } }, ballCarrier: { 'el-1': 'el-0' } }
    doc.animations = [{ id: 'a1', name: 'Napad', steps: [step] }]
    await expect(insertBoard(ALICE, legendId, doc)).resolves.toBeTruthy()
    const variants: unknown[] = [
      { ...step, durationMs: 0 },
      { ...step, transforms: [] },
      { ...step, transforms: { 'el-0': { x: 'a', y: 1 } } },
      { ...step, ballCarrier: 'el-0' },
      'step',
    ]
    for (const bad of variants) {
      await expect(insertBoard(ALICE, legendId, { ...doc, animations: [{ id: 'a1', name: 'Napad', steps: [bad] }] })).rejects.toThrow(/check|invalid_board_document/)
    }
    await expect(insertBoard(ALICE, legendId, { ...doc, animations: [{ id: 'a1', name: 'Napad', steps: Array(51).fill(step) }] })).rejects.toThrow(/check|invalid_board_document/)
  })

  it('isolates users and refuses another user’s legend', async () => {
    const { legendId } = await setup()
    await insertBoard(ALICE, legendId, createBoardDocument())
    await expect(t.as(BOB, () => q('select * from boards'))).resolves.toEqual([])
    await expect(insertBoard(BOB, legendId, createBoardDocument())).rejects.toThrow(/legend_not_found/)
    await expect(t.as(null, () => q('select * from boards'))).rejects.toThrow(/permission denied/)
    // Bob cannot update Alice's board
    const updated = await t.as(BOB, () => q("update boards set title = 'x' returning id"))
    expect(updated).toEqual([])
  })

  it('keeps legend_id null when the legend is not set and updates updated_at', async () => {
    const id = await insertBoard(ALICE, null, createBoardDocument())
    await t.as(ALICE, async () => {
      const [before] = await q<{ updated_at: string }>('select updated_at from boards where id = $1', [id])
      await q('select pg_sleep(0.01)')
      await q("update boards set title = 'Nova' where id = $1", [id])
      const [after] = await q<{ updated_at: string; title: string }>('select updated_at, title from boards where id = $1', [id])
      expect(after!.title).toBe('Nova')
      expect(new Date(after!.updated_at) > new Date(before!.updated_at)).toBe(true)
    })
  })
})
