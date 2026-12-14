import { useId } from 'react'
import { svgDataUrl } from '@/lib/sanitizeSvg'
import type { SymbolAppearance } from '@/domain/legend/types'
import { STROKE_UNIT, dashArray, lineLength } from './geometry'

/**
 * Draws one legend symbol centred at (0, 0) in pitch metres. Pure SVG, shared by the legend editor
 * and (from Phase 3) the tactical board, so a symbol looks identical everywhere.
 */
export function SymbolGlyph({ appearance }: { appearance: SymbolAppearance }) {
  const markerId = useId()
  const { shape, fillColor, strokeColor, size, label, number, lineStyle } = appearance
  const r = size / 2
  const sw = appearance.strokeWidth * STROKE_UNIT
  const text = number !== null ? String(number) : label
  const badge =
    text && shape !== 'text' && shape !== 'x' ? (
      <text
        x={0}
        y={0}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={size * (text.length > 2 ? 0.36 : 0.5)}
        fontWeight={700}
        fill={strokeColor}
        style={{ fontFamily: 'Inter Variable, sans-serif' }}
      >
        {text}
      </text>
    ) : null

  switch (shape) {
    case 'circle':
      return (
        <g data-shape="circle">
          <circle r={r - sw / 2} fill={fillColor} stroke={strokeColor} strokeWidth={sw} />
          {badge}
        </g>
      )
    case 'square':
      return (
        <g data-shape="square">
          <rect x={-r + sw / 2} y={-r + sw / 2} width={size - sw} height={size - sw} rx={size * 0.08} fill={fillColor} stroke={strokeColor} strokeWidth={sw} />
          {badge}
        </g>
      )
    case 'triangle': {
      const h = (size - sw) * 0.9
      return (
        <g data-shape="triangle">
          <polygon
            points={`0,${-h / 2} ${(size - sw) / 2},${h / 2} ${-(size - sw) / 2},${h / 2}`}
            fill={fillColor}
            stroke={strokeColor}
            strokeWidth={sw}
            strokeLinejoin="round"
          />
          {badge}
        </g>
      )
    }
    case 'x': {
      const d = r * 0.8
      const w = Math.max(sw, size * 0.14)
      return (
        <g data-shape="x" stroke={fillColor} strokeWidth={w} strokeLinecap="round">
          <line x1={-d} y1={-d} x2={d} y2={d} />
          <line x1={-d} y1={d} x2={d} y2={-d} />
        </g>
      )
    }
    case 'line':
    case 'arrow': {
      const half = lineLength(size) / 2
      const head = Math.max(0.5, sw * 3.5)
      return (
        <g data-shape={shape}>
          {shape === 'arrow' && (
            <defs>
              <marker id={markerId} viewBox="0 0 10 10" refX="8" refY="5" markerWidth={head / sw} markerHeight={head / sw} orient="auto">
                <path d="M0,0 L10,5 L0,10 z" fill={strokeColor} />
              </marker>
            </defs>
          )}
          <line
            x1={-half}
            y1={0}
            x2={shape === 'arrow' ? half - head * 0.4 : half}
            y2={0}
            stroke={strokeColor}
            strokeWidth={sw}
            strokeLinecap="round"
            strokeDasharray={dashArray(lineStyle, sw)}
            markerEnd={shape === 'arrow' ? `url(#${markerId})` : undefined}
          />
        </g>
      )
    }
    case 'text':
      return (
        <text
          data-shape="text"
          x={0}
          y={0}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={size * 0.8}
          fontWeight={700}
          fill={fillColor}
          style={{ fontFamily: 'Inter Variable, sans-serif' }}
        >
          {label ?? '?'}
        </text>
      )
    case 'custom_svg':
      return appearance.svgMarkup ? (
        <image data-shape="custom_svg" href={svgDataUrl(appearance.svgMarkup)} x={-r} y={-r} width={size} height={size} />
      ) : null
  }
}
