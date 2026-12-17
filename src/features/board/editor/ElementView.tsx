import { memo, useId } from 'react'
import { smoothPath, type PitchFrame } from '@/domain/board/geometry'
import { STEP_SIZE, type BoardElement, type LineElement, type Point, type ZoneElement } from '@/domain/board/types'
import { SymbolGlyph } from '@/features/legends/render/SymbolGlyph'
import { STROKE_UNIT, dashArray } from '@/features/legends/render/geometry'
import { displayFrame } from './frames'

const FONT = { fontFamily: 'Inter Variable, sans-serif' }

function linePathData(points: Point[], path: LineElement['path']): string {
  const [a, b, c] = points
  if (path === 'curved' && a && b && c) return `M${a.x} ${a.y} Q${b.x} ${b.y} ${c.x} ${c.y}`
  if (path === 'freehand') return smoothPath(points)
  return points.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join(' ')
}

function LineView({ el, frame }: { el: LineElement; frame: PitchFrame }) {
  const id = useId()
  const sw = el.width * STROKE_UNIT
  const d = linePathData(el.points.map(frame.toDisplay), el.path)
  return (
    <>
      <defs>
        <marker id={id} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill={el.color} />
        </marker>
      </defs>
      {/* wide invisible stroke = easy to hit with a finger */}
      <path d={d} fill="none" stroke="transparent" strokeWidth={Math.max(1.6, sw * 3)} strokeLinecap="round" />
      <path
        d={d}
        fill="none"
        stroke={el.color}
        strokeWidth={sw}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={dashArray(el.lineStyle, sw)}
        markerStart={el.arrowStart ? `url(#${id})` : undefined}
        markerEnd={el.arrowEnd ? `url(#${id})` : undefined}
      />
    </>
  )
}

function ZoneView({ el, frame }: { el: ZoneElement; frame: PitchFrame }) {
  const common = {
    fill: el.fill,
    fillOpacity: el.fillOpacity,
    stroke: el.stroke,
    strokeWidth: 0.15,
    strokeDasharray: dashArray(el.lineStyle, 0.15),
  }
  if (el.shape === 'polygon') return <polygon points={el.points.map(frame.toDisplay).map((p) => `${p.x},${p.y}`).join(' ')} {...common} />
  const { center: c, halfWidth: hw, halfHeight: hh, rotation } = displayFrame(el, frame)
  return (
    <g transform={`translate(${c.x} ${c.y}) rotate(${rotation})`}>
      {el.shape === 'rect' ? <rect x={-hw} y={-hh} width={hw * 2} height={hh * 2} {...common} /> : <ellipse rx={hw} ry={hh} {...common} />}
    </g>
  )
}

/** Draws one board element in display coordinates. Shared by the editor, previews and (later) export. */
export const ElementView = memo(function ElementView({ el, frame }: { el: BoardElement; frame: PitchFrame }) {
  const props = { 'data-id': el.id, 'data-kind': el.kind }
  switch (el.kind) {
    case 'symbol': {
      const p = frame.toDisplay(el)
      const appearance = {
        ...el.appearance,
        label: el.label !== undefined ? el.label : el.appearance.label,
        number: el.number !== undefined ? el.number : el.appearance.number,
      }
      return (
        <g {...props} transform={`translate(${p.x} ${p.y}) rotate(${el.rotation}) scale(${el.scale})`}>
          <circle r={Math.max(1.3, el.appearance.size / 2)} fill="transparent" />
          <SymbolGlyph appearance={appearance} />
        </g>
      )
    }
    case 'line':
      return (
        <g {...props}>
          <LineView el={el} frame={frame} />
        </g>
      )
    case 'zone':
      return (
        <g {...props}>
          <ZoneView el={el} frame={frame} />
        </g>
      )
    case 'text': {
      const p = frame.toDisplay(el)
      const lines = (el.text || ' ').split('\n')
      const top = -((lines.length - 1) * el.fontSize * 1.2) / 2
      return (
        <g {...props} transform={`translate(${p.x} ${p.y}) rotate(${el.rotation})`}>
          <text
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={el.fontSize}
            fontWeight={700}
            fill={el.color}
            stroke="rgba(15,23,42,0.45)"
            strokeWidth={el.fontSize * 0.08}
            paintOrder="stroke"
            style={FONT}
          >
            {lines.map((line, i) => (
              <tspan key={i} x={0} y={top + i * el.fontSize * 1.2}>
                {line || ' '}
              </tspan>
            ))}
          </text>
        </g>
      )
    }
    case 'step': {
      const p = frame.toDisplay(el)
      const r = STEP_SIZE / 2
      return (
        <g {...props} transform={`translate(${p.x} ${p.y})`}>
          <circle r={r - 0.08} fill={el.color} stroke="#0F172A" strokeWidth={0.16} />
          <text textAnchor="middle" dominantBaseline="central" fontSize={r * (el.value > 9 ? 0.95 : 1.15)} fontWeight={800} fill="#0F172A" style={FONT}>
            {el.value}
          </text>
        </g>
      )
    }
  }
})
