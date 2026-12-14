export const SYMBOL_SHAPES = ['circle', 'square', 'triangle', 'x', 'line', 'arrow', 'text', 'custom_svg'] as const
export type SymbolShape = (typeof SYMBOL_SHAPES)[number]

export const LINE_STYLES = ['solid', 'dashed', 'dotted'] as const
export type LineStyle = (typeof LINE_STYLES)[number]

export const SYSTEM_CATEGORY_KEYS = [
  'players',
  'goalkeepers',
  'opponents',
  'ball',
  'equipment',
  'movement',
  'passing',
  'zones',
  'custom',
] as const
export type SystemCategoryKey = (typeof SYSTEM_CATEGORY_KEYS)[number]

/** Shapes drawn as a line (preview length, line style, arrowhead). */
export const LINE_SHAPES: readonly SymbolShape[] = ['line', 'arrow']

export type Legend = {
  id: string
  name: string
  description: string
  isDefault: boolean
  sortOrder: number
  createdAt: string
  updatedAt: string
}

export type LegendCategory = {
  id: string
  legendId: string
  name: string
  systemKey: SystemCategoryKey | null
  sortOrder: number
}

/** Everything needed to draw a symbol. Board elements will keep a copy of this (appearance snapshot). */
export type SymbolAppearance = {
  name: string
  shape: SymbolShape
  fillColor: string
  strokeColor: string
  lineStyle: LineStyle | null
  /** Line weight in units of 0.1 m. */
  strokeWidth: number
  label: string | null
  number: number | null
  /** Diameter / length in metres. */
  size: number
  svgMarkup: string | null
}

export type LegendSymbol = SymbolAppearance & {
  id: string
  legendId: string
  categoryId: string
  description: string
  isActive: boolean
  sortOrder: number
  updatedAt: string
}

export type LegendDetail = Legend & { categories: LegendCategory[]; symbols: LegendSymbol[] }

/** Legend row for lists: legend + its active-or-inactive (not deleted) symbols, for counts and previews. */
export type LegendSummary = Legend & { symbols: LegendSymbol[] }
