import type { SymbolAppearance } from '@/domain/legend/types'
import { cn } from '@/lib/cn'
import { glyphExtent } from './geometry'
import { SymbolGlyph } from './SymbolGlyph'

export const PITCH_GREEN = '#2F7D3A'

type SymbolPreviewProps = {
  appearance: SymbolAppearance
  /** 'pitch' = as on the tactical board, 'paper' = as on a printed page. */
  background?: 'pitch' | 'paper'
  /** Fixed scale: show the symbol at its real size relative to a pitch area of this many metres. */
  areaMeters?: number
  className?: string
  title?: string
}

/** A symbol on a small piece of pitch. Without `areaMeters` the symbol is fitted to the tile. */
export function SymbolPreview({ appearance, background = 'pitch', areaMeters, className, title }: SymbolPreviewProps) {
  const { halfWidth, halfHeight } = glyphExtent(appearance)
  const span = areaMeters ?? Math.max(halfWidth, halfHeight) * 2 * 1.35
  const half = span / 2
  return (
    <svg
      viewBox={`${-half} ${-half} ${span} ${span}`}
      role="img"
      aria-label={title ?? appearance.name}
      className={cn('block rounded-md', className)}
    >
      <rect x={-half} y={-half} width={span} height={span} fill={background === 'pitch' ? PITCH_GREEN : '#FFFFFF'} />
      {areaMeters && (
        <line x1={-half} y1={half * 0.75} x2={half} y2={half * 0.75} stroke="#FFFFFF" strokeOpacity={0.5} strokeWidth={span * 0.006} />
      )}
      <SymbolGlyph appearance={appearance} />
    </svg>
  )
}
