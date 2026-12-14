import { z } from 'zod'
import type { MessageKey } from '@/i18n'
import { LINE_STYLES, SYMBOL_SHAPES, SYSTEM_CATEGORY_KEYS } from './types'

const msg = (key: MessageKey) => ({ error: key })

export const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/
export const MAX_SVG_LENGTH = 20_000

export const legendInputSchema = z.object({
  name: z.string().trim().min(1, msg('validation.required')).max(80, msg('validation.tooLong')),
  description: z.string().trim().max(500, msg('validation.tooLong')),
})
export type LegendInput = z.infer<typeof legendInputSchema>

export const categoryNameSchema = z
  .string()
  .trim()
  .min(1, msg('validation.required'))
  .max(60, msg('validation.tooLong'))

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, msg('validation.tooLong'))
    .transform((value) => (value === '' ? null : value))
    .nullable()

/** Editable symbol fields (form input, insert/update payload). */
export const symbolInputSchema = z
  .object({
    categoryId: z.string().min(1, msg('validation.required')),
    name: z.string().trim().min(1, msg('validation.required')).max(60, msg('validation.tooLong')),
    shape: z.enum(SYMBOL_SHAPES),
    fillColor: z.string().regex(HEX_COLOR, msg('validation.color')),
    strokeColor: z.string().regex(HEX_COLOR, msg('validation.color')),
    lineStyle: z.enum(LINE_STYLES).nullable(),
    strokeWidth: z.number(msg('validation.number')).min(0.5, msg('validation.range')).max(10, msg('validation.range')),
    label: optionalText(4),
    number: z.number(msg('validation.number')).int(msg('validation.number')).min(0, msg('validation.range')).max(99, msg('validation.range')).nullable(),
    size: z.number(msg('validation.number')).min(0.3, msg('validation.range')).max(12, msg('validation.range')),
    description: z.string().trim().max(500, msg('validation.tooLong')),
    svgMarkup: z.string().max(MAX_SVG_LENGTH, msg('validation.svgTooLarge')).nullable(),
    isActive: z.boolean(),
  })
  .superRefine((value, ctx) => {
    if (value.shape === 'custom_svg' && !value.svgMarkup) {
      ctx.addIssue({ code: 'custom', path: ['svgMarkup'], message: 'validation.svgRequired' })
    }
    if (value.shape === 'text' && !value.label) {
      ctx.addIssue({ code: 'custom', path: ['label'], message: 'validation.labelRequired' })
    }
  })
  .transform((value) => ({
    ...value,
    svgMarkup: value.shape === 'custom_svg' ? value.svgMarkup : null,
    lineStyle: value.shape === 'line' || value.shape === 'arrow' ? (value.lineStyle ?? 'solid') : null,
  }))
export type SymbolInput = z.output<typeof symbolInputSchema>
export type SymbolFormValues = z.input<typeof symbolInputSchema>

// ---------------------------------------------------------------------------
// JSON import / export format: 'box-to-box.legend', version 1
// ---------------------------------------------------------------------------
export const LEGEND_EXPORT_FORMAT = 'box-to-box.legend'

const exportCategorySchema = z.object({
  key: z.string().min(1),
  name: z.string().trim().min(1, msg('validation.required')).max(60, msg('validation.tooLong')),
  systemKey: z.enum(SYSTEM_CATEGORY_KEYS).nullable(),
  sortOrder: z.number().int(),
})

const exportSymbolSchema = z
  .object({
    categoryKey: z.string().min(1),
    name: z.string().trim().min(1, msg('validation.required')).max(60, msg('validation.tooLong')),
    shape: z.enum(SYMBOL_SHAPES, msg('validation.shape')),
    fillColor: z.string().regex(HEX_COLOR, msg('validation.color')),
    strokeColor: z.string().regex(HEX_COLOR, msg('validation.color')),
    lineStyle: z.enum(LINE_STYLES).nullable(),
    strokeWidth: z.number().min(0.5, msg('validation.range')).max(10, msg('validation.range')),
    label: z.string().min(1).max(4, msg('validation.tooLong')).nullable(),
    number: z.number().int().min(0, msg('validation.range')).max(99, msg('validation.range')).nullable(),
    size: z.number().min(0.3, msg('validation.range')).max(12, msg('validation.range')),
    description: z.string().max(500, msg('validation.tooLong')),
    svgMarkup: z.string().max(MAX_SVG_LENGTH, msg('validation.svgTooLarge')).nullable(),
    isActive: z.boolean(),
    sortOrder: z.number().int(),
  })
  .refine((s) => (s.shape === 'custom_svg') === (s.svgMarkup !== null), {
    path: ['svgMarkup'],
    message: 'validation.svgRequired',
  })

export const legendExportSchema = z
  .object({
    format: z.literal(LEGEND_EXPORT_FORMAT, msg('import.wrongFormat')),
    version: z.literal(1, msg('import.wrongVersion')),
    exportedAt: z.string().optional(),
    legend: z.object({
      name: z.string().trim().min(1, msg('validation.required')).max(80, msg('validation.tooLong')),
      description: z.string().max(500, msg('validation.tooLong')),
    }),
    categories: z.array(exportCategorySchema).max(100),
    symbols: z.array(exportSymbolSchema).max(500),
  })
  .superRefine((value, ctx) => {
    const keys = new Set(value.categories.map((c) => c.key))
    value.symbols.forEach((symbol, index) => {
      if (!keys.has(symbol.categoryKey)) {
        ctx.addIssue({ code: 'custom', path: ['symbols', index, 'categoryKey'], message: 'import.unknownCategory' })
      }
    })
  })
export type LegendExport = z.infer<typeof legendExportSchema>
