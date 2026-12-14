import { z } from 'zod'
import { supabase } from '@/lib/supabase'
import { AppError, toAppError } from '@/lib/errors'
import { defaultLegendPayload, emptyLegendPayload } from '@/domain/legend/defaultLegend'
import { toLegendExport } from '@/domain/legend/exchange'
import type { LegendExport, LegendInput, SymbolInput } from '@/domain/legend/schemas'
import {
  LINE_STYLES,
  SYMBOL_SHAPES,
  SYSTEM_CATEGORY_KEYS,
  type LegendCategory,
  type LegendDetail,
  type LegendSummary,
  type LegendSymbol,
} from '@/domain/legend/types'

// ---------------------------------------------------------------------------
// Row validation (snake_case from Postgres → domain types)
// ---------------------------------------------------------------------------
const legendRow = z
  .object({
    id: z.string(),
    name: z.string(),
    description: z.string(),
    is_default: z.boolean(),
    sort_order: z.number(),
    created_at: z.string(),
    updated_at: z.string(),
  })
  .transform((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    isDefault: r.is_default,
    sortOrder: r.sort_order,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }))

const categoryRow = z
  .object({
    id: z.string(),
    legend_id: z.string(),
    name: z.string(),
    system_key: z.enum(SYSTEM_CATEGORY_KEYS).nullable(),
    sort_order: z.number(),
  })
  .transform(
    (r): LegendCategory => ({ id: r.id, legendId: r.legend_id, name: r.name, systemKey: r.system_key, sortOrder: r.sort_order }),
  )

const symbolRow = z
  .object({
    id: z.string(),
    legend_id: z.string(),
    category_id: z.string(),
    name: z.string(),
    shape: z.enum(SYMBOL_SHAPES),
    fill_color: z.string(),
    stroke_color: z.string(),
    line_style: z.enum(LINE_STYLES).nullable(),
    stroke_width: z.coerce.number(),
    label: z.string().nullable(),
    number: z.number().nullable(),
    size: z.coerce.number(),
    description: z.string(),
    svg_markup: z.string().nullable(),
    is_active: z.boolean(),
    sort_order: z.number(),
    updated_at: z.string(),
  })
  .transform(
    (r): LegendSymbol => ({
      id: r.id,
      legendId: r.legend_id,
      categoryId: r.category_id,
      name: r.name,
      shape: r.shape,
      fillColor: r.fill_color,
      strokeColor: r.stroke_color,
      lineStyle: r.line_style,
      strokeWidth: r.stroke_width,
      label: r.label,
      number: r.number,
      size: r.size,
      description: r.description,
      svgMarkup: r.svg_markup,
      isActive: r.is_active,
      sortOrder: r.sort_order,
      updatedAt: r.updated_at,
    }),
  )

const SYMBOL_COLUMNS =
  'id, legend_id, category_id, name, shape, fill_color, stroke_color, line_style, stroke_width, label, number, size, description, svg_markup, is_active, sort_order, updated_at'
const LEGEND_COLUMNS = 'id, name, description, is_default, sort_order, created_at, updated_at'

const byOrder = <T extends { sortOrder: number }>(a: T, b: T) => a.sortOrder - b.sortOrder

function db() {
  if (!supabase) throw new AppError('errors.noDatabase')
  return supabase
}

/** Runs a Supabase call and converts any failure into an AppError. */
async function run<T>(call: () => PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  try {
    const { data, error } = await call()
    if (error) throw error
    return data
  } catch (error) {
    throw toAppError(error)
  }
}

function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data)
  if (!result.success) throw new AppError('errors.unexpectedData', { cause: result.error })
  return result.data
}

function symbolToRow(input: SymbolInput) {
  return {
    category_id: input.categoryId,
    name: input.name,
    shape: input.shape,
    fill_color: input.fillColor,
    stroke_color: input.strokeColor,
    line_style: input.lineStyle,
    stroke_width: input.strokeWidth,
    label: input.label,
    number: input.number,
    size: input.size,
    description: input.description,
    svg_markup: input.svgMarkup,
    is_active: input.isActive,
  }
}

// ---------------------------------------------------------------------------
// Legends
// ---------------------------------------------------------------------------
export async function listLegends(): Promise<LegendSummary[]> {
  const rows = await run(() =>
    db()
      .from('legends')
      .select(`${LEGEND_COLUMNS}, legend_symbols(${SYMBOL_COLUMNS})`)
      .is('deleted_at', null)
      .is('legend_symbols.deleted_at', null)
      .order('sort_order')
      .order('created_at'),
  )
  return parse(z.array(z.looseObject({ legend_symbols: z.array(symbolRow) })), rows).map((row) => ({
    ...parse(legendRow, row),
    symbols: row.legend_symbols.sort(byOrder),
  }))
}

/** Lists legends; on first use creates the default legend (idempotent on the server). */
export async function listLegendsWithBootstrap(): Promise<LegendSummary[]> {
  const legends = await listLegends()
  if (legends.length > 0) return legends
  await run(() => db().rpc('bootstrap_legends', { p_default_payload: defaultLegendPayload() }))
  return listLegends()
}

export async function getLegend(id: string): Promise<LegendDetail> {
  const row = await run(() =>
    db()
      .from('legends')
      .select(`${LEGEND_COLUMNS}, legend_categories(id, legend_id, name, system_key, sort_order), legend_symbols(${SYMBOL_COLUMNS})`)
      .eq('id', id)
      .is('deleted_at', null)
      .is('legend_symbols.deleted_at', null)
      .maybeSingle(),
  )
  if (!row) throw new AppError('errors.notFound')
  const parsed = parse(
    z.looseObject({ legend_categories: z.array(categoryRow), legend_symbols: z.array(symbolRow) }),
    row,
  )
  return {
    ...parse(legendRow, row),
    categories: parsed.legend_categories.sort(byOrder),
    symbols: parsed.legend_symbols.sort(byOrder),
  }
}

export async function importLegend(payload: LegendExport, makeDefault = false): Promise<string> {
  const id = await run(() => db().rpc('import_legend', { p_payload: payload, p_make_default: makeDefault }))
  return parse(z.string(), id)
}

export const createLegend = (input: LegendInput) => importLegend(emptyLegendPayload(input.name, input.description))

export const duplicateLegend = (legend: LegendDetail, name: string) => importLegend(toLegendExport(legend, { name }))

export async function updateLegend(id: string, input: LegendInput): Promise<void> {
  await run(() => db().from('legends').update({ name: input.name, description: input.description }).eq('id', id))
}

export async function setDefaultLegend(id: string): Promise<void> {
  await run(() => db().rpc('set_default_legend', { p_legend_id: id }))
}

export async function deleteLegend(id: string): Promise<void> {
  await run(() => db().rpc('delete_legend', { p_legend_id: id }))
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------
export async function createCategory(legendId: string, name: string, sortOrder: number): Promise<void> {
  await run(() => db().from('legend_categories').insert({ legend_id: legendId, name, sort_order: sortOrder }))
}

export async function renameCategory(id: string, name: string): Promise<void> {
  await run(() => db().from('legend_categories').update({ name }).eq('id', id))
}

export async function deleteCategory(id: string): Promise<void> {
  await run(() => db().rpc('delete_legend_category', { p_category_id: id }))
}

export async function reorderCategories(ids: string[]): Promise<void> {
  await run(() => db().rpc('reorder_legend_categories', { p_category_ids: ids }))
}

// ---------------------------------------------------------------------------
// Symbols
// ---------------------------------------------------------------------------
export async function createSymbol(legendId: string, input: SymbolInput, sortOrder: number): Promise<string> {
  const row = await run(() =>
    db()
      .from('legend_symbols')
      .insert({ ...symbolToRow(input), legend_id: legendId, sort_order: sortOrder })
      .select('id')
      .single(),
  )
  return parse(z.object({ id: z.string() }), row).id
}

export async function updateSymbol(id: string, input: SymbolInput): Promise<void> {
  await run(() => db().from('legend_symbols').update(symbolToRow(input)).eq('id', id))
}

/** Soft delete: boards that used the symbol keep their own copy of its appearance. */
export async function deleteSymbol(id: string): Promise<void> {
  await run(() => db().from('legend_symbols').update({ deleted_at: new Date().toISOString() }).eq('id', id))
}

export async function reorderSymbols(ids: string[]): Promise<void> {
  await run(() => db().rpc('reorder_legend_symbols', { p_symbol_ids: ids }))
}

/** How many boards use each symbol (0 until boards exist in Phase 3). */
export async function getSymbolUsage(id: string): Promise<number> {
  const rows = await run(() => db().rpc('legend_symbol_usage', { p_symbol_ids: [id] }))
  const parsed = parse(z.array(z.object({ symbol_id: z.string(), usage_count: z.number() })), rows)
  return parsed[0]?.usage_count ?? 0
}
