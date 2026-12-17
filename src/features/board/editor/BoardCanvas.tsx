import { useEffect, useMemo, useRef, useState } from 'react'
import { t } from '@/i18n'
import { cn } from '@/lib/cn'
import { pitchFrame, type PitchFrame } from '@/domain/board/geometry'
import type { BoardElement } from '@/domain/board/types'
import { ElementView } from './ElementView'
import { displayFrame, unitsPerPixel } from './frames'
import { useBoardPointer } from './interaction'
import { PitchView } from './PitchView'
import { useEditor, useEditorStore } from './store'

const ACCENT = '#22C55E'

function Handle({ name, x, y, r }: { name: string; x: number; y: number; r: number }) {
  return (
    <g data-handle={name} style={{ cursor: name === 'rotate' ? 'grab' : 'nwse-resize' }}>
      <circle cx={x} cy={y} r={r * 1.6} fill="transparent" />
      <circle cx={x} cy={y} r={r} fill="#FFFFFF" stroke={ACCENT} strokeWidth={r * 0.4} />
    </g>
  )
}

function SelectionOverlay({ frame, upp, coarse }: { frame: PitchFrame; upp: number; coarse: boolean }) {
  const selection = useEditor((s) => s.selection)
  const elements = useEditor((s) => s.doc.elements)
  const mode = useEditor((s) => s.mode)
  const tool = useEditor((s) => s.tool)
  const selected = useMemo(() => elements.filter((el) => selection.includes(el.id)), [elements, selection])
  if (selected.length === 0 || tool !== 'select') return null
  const r = (coarse ? 9 : 6) * upp
  const pad = 4 * upp
  const single = selected.length === 1 ? selected[0]! : null

  return (
    <g pointerEvents="none" data-selection>
      {selected.map((el) => {
        const f = displayFrame(el, frame)
        return (
          <rect
            key={el.id}
            x={f.center.x - f.halfWidth - pad}
            y={f.center.y - f.halfHeight - pad}
            width={(f.halfWidth + pad) * 2}
            height={(f.halfHeight + pad) * 2}
            transform={f.rotation ? `rotate(${f.rotation} ${f.center.x} ${f.center.y})` : undefined}
            fill="none"
            stroke={el.locked ? '#F59E0B' : ACCENT}
            strokeWidth={1.5 * upp}
            strokeDasharray={`${4 * upp} ${3 * upp}`}
          />
        )
      })}
      {single && !single.locked && <SingleHandles el={single} frame={frame} r={r} pad={pad} simple={mode === 'simple'} />}
    </g>
  )
}

function SingleHandles({ el, frame, r, pad, simple }: { el: BoardElement; frame: PitchFrame; r: number; pad: number; simple: boolean }) {
  const f = displayFrame(el, frame)
  const rot = (x: number, y: number) => {
    const a = (f.rotation * Math.PI) / 180
    return { x: f.center.x + x * Math.cos(a) - y * Math.sin(a), y: f.center.y + x * Math.sin(a) + y * Math.cos(a) }
  }
  const pointHandles = el.kind === 'line' ? (el.path === 'freehand' ? [0, el.points.length - 1] : el.points.map((_, i) => i)) : el.kind === 'zone' && el.shape === 'polygon' ? el.points.map((_, i) => i) : []
  const points = el.kind === 'line' || el.kind === 'zone' ? el.points.map(frame.toDisplay) : []
  // keep handles well away from the centre of small symbols, so dragging the symbol never grabs a handle
  const ex = Math.max(f.halfWidth + pad, r * 2.4)
  const ey = Math.max(f.halfHeight + pad, r * 2.4)
  const top = rot(0, -ey)
  const rotateAt = rot(0, -ey - r * 4)
  const corner = rot(ex, ey)
  return (
    <g pointerEvents="all">
      {el.kind !== 'step' && (
        <>
          <line x1={top.x} y1={top.y} x2={rotateAt.x} y2={rotateAt.y} stroke={ACCENT} strokeWidth={r * 0.3} pointerEvents="none" />
          <Handle name="rotate" x={rotateAt.x} y={rotateAt.y} r={r} />
        </>
      )}
      {!simple && el.kind !== 'step' && el.kind !== 'line' && <Handle name="resize" x={corner.x} y={corner.y} r={r} />}
      {pointHandles.map((i) => (
        <Handle key={i} name={`point-${i}`} x={points[i]!.x} y={points[i]!.y} r={r * 0.85} />
      ))}
    </g>
  )
}

function DraftView({ frame, upp }: { frame: PitchFrame; upp: number }) {
  const draft = useEditor((s) => s.draft)
  if (!draft) return null
  if (draft.type === 'marquee') {
    const { from, to } = draft
    return (
      <rect
        x={Math.min(from.x, to.x)}
        y={Math.min(from.y, to.y)}
        width={Math.abs(to.x - from.x)}
        height={Math.abs(to.y - from.y)}
        fill="rgba(34,197,94,0.12)"
        stroke={ACCENT}
        strokeWidth={upp}
        pointerEvents="none"
      />
    )
  }
  const pts = [...draft.points, ...(draft.cursor ? [draft.cursor] : [])].map(frame.toDisplay)
  return (
    <g pointerEvents="none">
      <polyline points={pts.map((p) => `${p.x},${p.y}`).join(' ')} fill="rgba(250,204,21,0.2)" stroke="#FACC15" strokeWidth={2 * upp} strokeDasharray={`${5 * upp} ${3 * upp}`} />
      {draft.points.map(frame.toDisplay).map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={(i === 0 ? 7 : 4) * upp} fill={i === 0 ? '#FACC15' : '#FFFFFF'} stroke="#0F172A" strokeWidth={upp} />
      ))}
    </g>
  )
}

/** The interactive SVG board. Coordinates: pitch metres (document) → display units (view box). */
export function BoardCanvas() {
  const store = useEditorStore()
  const pitch = useEditor((s) => s.doc.pitch)
  const elements = useEditor((s) => s.doc.elements)
  const view = useEditor((s) => s.view)
  const tool = useEditor((s) => s.tool)
  const frame = useMemo(() => pitchFrame(pitch), [pitch])
  const svgRef = useRef<SVGSVGElement>(null)
  const [size, setSize] = useState({ width: 800, height: 600 })
  const [coarse] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches)
  const handlers = useBoardPointer(svgRef, frame)

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    store.setState({ canvas: svg })
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(([entry]) => entry && setSize({ width: entry.contentRect.width, height: entry.contentRect.height })) : null
    observer?.observe(svg)
    return () => {
      observer?.disconnect()
      store.setState({ canvas: null })
    }
  }, [store])

  const upp = unitsPerPixel(view, size)

  return (
    <svg
      ref={svgRef}
      data-testid="board-canvas"
      role="application"
      aria-label={t('board.canvas')}
      viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
      preserveAspectRatio="xMidYMid meet"
      className={cn('block size-full touch-none select-none', tool !== 'select' && 'cursor-crosshair')}
      {...handlers}
    >
      <PitchView pitch={pitch} />
      <g>
        {elements.map((el) => (
          <ElementView key={el.id} el={el} frame={frame} />
        ))}
      </g>
      <SelectionOverlay frame={frame} upp={upp} coarse={coarse} />
      <DraftView frame={frame} upp={upp} />
    </svg>
  )
}

/** Static, non-interactive rendering (board lists, previews). */
export function BoardPreview({ document, className }: { document: import('@/domain/board/types').BoardDocument; className?: string }) {
  const frame = pitchFrame(document.pitch)
  return (
    <svg viewBox={`-1 -1 ${frame.width + 2} ${frame.height + 2}`} className={className} aria-hidden="true">
      <PitchView pitch={document.pitch} />
      {document.elements.map((el) => (
        <ElementView key={el.id} el={el} frame={frame} />
      ))}
    </svg>
  )
}
