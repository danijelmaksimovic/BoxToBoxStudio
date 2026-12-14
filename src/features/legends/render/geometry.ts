import type { LineStyle, SymbolAppearance } from '@/domain/legend/types'

/** Line weight unit: strokeWidth 1 = 0.1 m on the pitch. */
export const STROKE_UNIT = 0.1

/** Length of a line/arrow symbol when drawn as a preview (metres). */
export const lineLength = (size: number) => Math.max(2, size * 1.5)

export function dashArray(style: LineStyle | null, width: number): string | undefined {
  if (style === 'dashed') return `${width * 3} ${width * 2}`
  if (style === 'dotted') return `0.001 ${width * 2}`
  return undefined
}

/** Half-extent of the drawn symbol around its origin, for fitting it into a view box. */
export function glyphExtent(appearance: Pick<SymbolAppearance, 'shape' | 'size'>): { halfWidth: number; halfHeight: number } {
  if (appearance.shape === 'line' || appearance.shape === 'arrow') {
    return { halfWidth: lineLength(appearance.size) / 2, halfHeight: 0.6 }
  }
  return { halfWidth: appearance.size / 2, halfHeight: appearance.size / 2 }
}
