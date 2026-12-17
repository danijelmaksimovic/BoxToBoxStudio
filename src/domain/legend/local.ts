import type { LegendExport } from './schemas'
import type { LegendDetail } from './types'

/** Turns an export payload into a legend as the API returns it (used for the offline scratch board and tests). */
export function payloadToDetail(payload: LegendExport, legendId: string): LegendDetail {
  const now = new Date(0).toISOString()
  return {
    id: legendId,
    name: payload.legend.name,
    description: payload.legend.description,
    isDefault: true,
    sortOrder: 0,
    createdAt: now,
    updatedAt: now,
    categories: payload.categories.map((c) => ({
      id: `${legendId}-cat-${c.key}`,
      legendId,
      name: c.name,
      systemKey: c.systemKey,
      sortOrder: c.sortOrder,
    })),
    symbols: payload.symbols.map(({ categoryKey, ...symbol }, index) => ({
      ...symbol,
      id: `${legendId}-sym-${index}`,
      legendId,
      categoryId: `${legendId}-cat-${categoryKey}`,
      updatedAt: now,
    })),
  }
}
