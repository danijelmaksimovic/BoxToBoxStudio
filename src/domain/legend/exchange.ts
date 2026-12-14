import { LEGEND_EXPORT_FORMAT, legendExportSchema, type LegendExport } from './schemas'
import type { LegendDetail } from './types'

/** Builds the portable JSON payload for a legend (deleted symbols are never exported). */
export function toLegendExport(legend: LegendDetail, overrides?: { name?: string }): LegendExport {
  return {
    format: LEGEND_EXPORT_FORMAT,
    version: 1,
    exportedAt: new Date().toISOString(),
    legend: { name: overrides?.name ?? legend.name, description: legend.description },
    categories: legend.categories.map((c) => ({ key: c.id, name: c.name, systemKey: c.systemKey, sortOrder: c.sortOrder })),
    symbols: legend.symbols.map((s) => ({
      categoryKey: s.categoryId,
      name: s.name,
      shape: s.shape,
      fillColor: s.fillColor,
      strokeColor: s.strokeColor,
      lineStyle: s.lineStyle,
      strokeWidth: s.strokeWidth,
      label: s.label,
      number: s.number,
      size: s.size,
      description: s.description,
      svgMarkup: s.svgMarkup,
      isActive: s.isActive,
      sortOrder: s.sortOrder,
    })),
  }
}

export type ImportIssue = { path: (string | number)[]; message: string }

export type ParseResult = { ok: true; payload: LegendExport } | { ok: false; issues: ImportIssue[] }

/** Parses and validates file content. Never throws. */
export function parseLegendFile(text: string): ParseResult {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    return { ok: false, issues: [{ path: [], message: 'import.notJson' }] }
  }
  const result = legendExportSchema.safeParse(json)
  if (result.success) return { ok: true, payload: result.data }
  return {
    ok: false,
    issues: result.error.issues.slice(0, 20).map((issue) => ({
      path: issue.path.map((p) => (typeof p === 'symbol' ? String(p) : p)),
      message: issue.message,
    })),
  }
}
