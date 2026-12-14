// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'
import { defaultLegendPayload, emptyLegendPayload } from '@/domain/legend/defaultLegend'
import { createTestDb, type TestDb } from './harness'

const ALICE = '00000000-0000-0000-0000-0000000000a1'
const BOB = '00000000-0000-0000-0000-0000000000b2'

let t: TestDb

async function q<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
  return (await t.db.query<T>(sql, params)).rows
}

async function bootstrap(user: string) {
  return t.as(user, async () => {
    const [row] = await q<{ id: string | null }>('select public.bootstrap_legends($1::jsonb) as id', [
      JSON.stringify(defaultLegendPayload()),
    ])
    return row!.id
  })
}

async function importLegend(user: string, name: string) {
  return t.as(user, async () => {
    const [row] = await q<{ id: string }>('select public.import_legend($1::jsonb) as id', [
      JSON.stringify(emptyLegendPayload(name)),
    ])
    return row!.id
  })
}

async function expectError(promise: Promise<unknown>, message: RegExp) {
  await expect(promise).rejects.toThrow(message)
}

beforeEach(async () => {
  t = await createTestDb()
  await t.createUser(ALICE)
  await t.createUser(BOB)
})

describe('bootstrap and import', () => {
  it('creates the default legend with categories and symbols, once', async () => {
    const id = await bootstrap(ALICE)
    expect(id).toBeTruthy()
    expect(await bootstrap(ALICE)).toBeNull()

    await t.as(ALICE, async () => {
      const legends = await q<{ name: string; is_default: boolean }>('select name, is_default from legends')
      expect(legends).toEqual([{ name: 'Default Football Legend', is_default: true }])
      const [cats] = await q<{ n: number }>('select count(*)::int as n from legend_categories')
      expect(cats!.n).toBe(9)
      const [syms] = await q<{ n: number }>('select count(*)::int as n from legend_symbols')
      expect(syms!.n).toBe(defaultLegendPayload().symbols.length)
    })
  })

  it('rejects an unknown format', async () => {
    await expectError(
      t.as(ALICE, () => q(`select public.import_legend('{"format":"x","version":1}'::jsonb)`)),
      /unsupported_format/,
    )
  })

  it('import is atomic: an invalid symbol leaves nothing behind', async () => {
    const payload = defaultLegendPayload()
    payload.symbols[0]!.fillColor = 'red'
    await expectError(t.as(ALICE, () => q('select public.import_legend($1::jsonb)', [JSON.stringify(payload)])), /check/)
    await t.as(ALICE, async () => expect(await q('select id from legends')).toEqual([]))
  })
})

describe('row level security', () => {
  it('isolates users and blocks anon', async () => {
    const aliceLegend = await bootstrap(ALICE)
    await bootstrap(BOB)

    await t.as(BOB, async () => {
      const visible = await q<{ id: string }>('select id from legends')
      expect(visible.map((r) => r.id)).not.toContain(aliceLegend)
      // cannot attach a category to someone else's legend
      await expectError(
        q(`insert into legend_categories (legend_id, name) values ($1, 'Hack')`, [aliceLegend]),
        /legend_not_found/,
      )
      // cannot change someone else's rows (no rows visible → 0 updated)
      const updated = await q(`update legends set name = 'x' where id = $1 returning id`, [aliceLegend])
      expect(updated).toEqual([])
    })

    await expectError(t.as(null, () => q('select id from legends')), /permission denied/)
    await expectError(
      t.as(null, () => q('select public.bootstrap_legends($1::jsonb)', [JSON.stringify(defaultLegendPayload())])),
      /permission denied/,
    )
  })

  it('a symbol must use a category of the same legend', async () => {
    const first = await bootstrap(ALICE)
    const second = await importLegend(ALICE, 'Druga')
    await t.as(ALICE, async () => {
      const [cat] = await q<{ id: string }>('select id from legend_categories where legend_id = $1 limit 1', [second])
      await expectError(
        q(
          `insert into legend_symbols (legend_id, category_id, name, shape, fill_color, stroke_color)
           values ($1, $2, 'X', 'circle', '#000000', '#ffffff')`,
          [first, cat!.id],
        ),
        /category_not_in_legend/,
      )
    })
  })
})

describe('constraints', () => {
  it('validates colours, custom SVG and text labels', async () => {
    const legend = await bootstrap(ALICE)
    await t.as(ALICE, async () => {
      const [cat] = await q<{ id: string }>(`select id from legend_categories where system_key = 'custom' and legend_id = $1`, [legend])
      const insert = (shape: string, fill: string, svg: string | null = null, label: string | null = null) =>
        q(
          `insert into legend_symbols (legend_id, category_id, name, shape, fill_color, stroke_color, svg_markup, label)
           values ($1, $2, 'S', $3::symbol_shape, $4, '#ffffff', $5, $6)`,
          [legend, cat!.id, shape, fill, svg, label],
        )
      await expectError(insert('circle', 'blue'), /check constraint/)
      await expectError(insert('custom_svg', '#000000'), /svg_iff_custom/)
      await expectError(insert('custom_svg', '#000000', '<svg onload="alert(1)"></svg>'), /check constraint/)
      await expectError(insert('text', '#000000'), /text_needs_label/)
      await insert('text', '#000000', null, 'A')
    })
  })

  it('keeps updated_at current', async () => {
    const legend = await bootstrap(ALICE)
    await t.as(ALICE, async () => {
      const [before] = await q<{ updated_at: Date }>('select updated_at from legends where id = $1', [legend])
      await new Promise((r) => setTimeout(r, 15))
      await q(`update legends set name = 'Nova' where id = $1`, [legend])
      const [after] = await q<{ updated_at: Date }>('select updated_at from legends where id = $1', [legend])
      expect(after!.updated_at.getTime()).toBeGreaterThan(before!.updated_at.getTime())
    })
  })
})

describe('legend operations', () => {
  it('keeps exactly one default legend', async () => {
    const first = await bootstrap(ALICE)
    const second = await importLegend(ALICE, 'Druga')
    await t.as(ALICE, async () => {
      await q('select public.set_default_legend($1)', [second])
      const rows = await q<{ id: string }>('select id from legends where is_default')
      expect(rows.map((r) => r.id)).toEqual([second])
      expect(first).not.toBe(second)
    })
  })

  it('cannot delete the last legend; deleting the default moves it', async () => {
    const first = await bootstrap(ALICE)
    await expectError(t.as(ALICE, () => q('select public.delete_legend($1)', [first])), /last_legend/)

    const second = await importLegend(ALICE, 'Druga')
    await t.as(ALICE, async () => {
      await q('select public.delete_legend($1)', [first])
      const rows = await q<{ id: string; is_default: boolean; deleted: boolean }>(
        'select id, is_default, deleted_at is not null as deleted from legends order by created_at',
      )
      expect(rows).toEqual([
        { id: first, is_default: false, deleted: true },
        { id: second, is_default: true, deleted: false },
      ])
      // soft delete: symbols are still there
      const [n] = await q<{ n: number }>('select count(*)::int as n from legend_symbols where legend_id = $1', [first])
      expect(n!.n).toBeGreaterThan(0)
    })
  })
})

describe('categories and symbols', () => {
  it('deletes only empty, non-custom categories and keeps soft-deleted symbols', async () => {
    const legend = await bootstrap(ALICE)
    await t.as(ALICE, async () => {
      const cat = async (key: string) =>
        (await q<{ id: string }>('select id from legend_categories where legend_id = $1 and system_key = $2', [legend, key]))[0]!.id

      await expectError(q('select public.delete_legend_category($1)', [await cat('custom')]), /custom_category_protected/)
      await expectError(q('select public.delete_legend_category($1)', [await cat('players')]), /category_not_empty/)

      const players = await cat('players')
      await q('update legend_symbols set deleted_at = now() where category_id = $1', [players])
      await q('select public.delete_legend_category($1)', [players])

      const [moved] = await q<{ system_key: string }>(
        `select c.system_key from legend_symbols s join legend_categories c on c.id = s.category_id where s.name = 'Igrač'`,
      )
      expect(moved!.system_key).toBe('custom')
    })
  })

  it('reorders symbols and reports usage', async () => {
    const legend = await bootstrap(ALICE)
    await t.as(ALICE, async () => {
      const ids = (
        await q<{ id: string }>(
          `select s.id from legend_symbols s join legend_categories c on c.id = s.category_id
           where s.legend_id = $1 and c.system_key = 'equipment' order by s.sort_order`,
          [legend],
        )
      ).map((r) => r.id)
      const reversed = [...ids].reverse()
      await q('select public.reorder_legend_symbols($1::uuid[])', [reversed])
      const after = (await q<{ id: string }>('select id from legend_symbols where id = any($1::uuid[]) order by sort_order', [ids])).map(
        (r) => r.id,
      )
      expect(after).toEqual(reversed)

      const usage = await q<{ symbol_id: string; usage_count: number }>('select * from public.legend_symbol_usage($1::uuid[])', [ids])
      expect(usage).toHaveLength(ids.length)
      expect(usage.every((u) => u.usage_count === 0)).toBe(true)
    })
  })
})
