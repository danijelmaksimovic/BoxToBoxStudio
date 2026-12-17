import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { t } from '@/i18n'
import { cn } from '@/lib/cn'
import { addElements, createSymbolElement } from '@/domain/board/document'
import { pitchFrame } from '@/domain/board/geometry'
import type { LegendDetail, LegendSymbol, SystemCategoryKey } from '@/domain/legend/types'
import { LINE_SHAPES } from '@/domain/legend/types'
import { SymbolPreview } from '@/features/legends/render/SymbolPreview'
import { clientToPitch } from './interaction'
import { useEditor, useEditorStore } from './store'

const SIMPLE_CATEGORIES: SystemCategoryKey[] = ['players', 'goalkeepers', 'opponents', 'ball', 'equipment']

type Drag = { symbol: LegendSymbol; start: { x: number; y: number }; x: number; y: number; active: boolean }

/** Symbols of the board's legend, grouped by category. Tap = arm for placing; drag = drop on the board. */
export function Palette({ legend, onPicked }: { legend: LegendDetail | null; onPicked?: () => void }) {
  const store = useEditorStore()
  const mode = useEditor((s) => s.mode)
  const armed = useEditor((s) => s.armedSymbol)
  const [drag, setDrag] = useState<Drag | null>(null)
  const dragRef = useRef<Drag | null>(null)
  const suppressClick = useRef(false)

  const sections = useMemo(() => {
    if (!legend) return []
    return legend.categories
      .filter((c) => mode === 'advanced' || (c.systemKey && SIMPLE_CATEGORIES.includes(c.systemKey)))
      .map((category) => ({
        category,
        symbols: legend.symbols.filter((s) => s.categoryId === category.id && s.isActive && (mode === 'advanced' || !LINE_SHAPES.includes(s.shape))),
      }))
      .filter((section) => section.symbols.length > 0)
  }, [legend, mode])

  function pick(symbol: LegendSymbol) {
    const s = store.getState()
    if (LINE_SHAPES.includes(symbol.shape)) {
      s.armLine({
        path: 'straight',
        lineStyle: symbol.lineStyle ?? 'solid',
        semantic: symbol.shape === 'arrow' ? 'pass' : 'generic',
        color: symbol.strokeColor,
        width: Math.max(1, symbol.strokeWidth),
        arrowEnd: symbol.shape === 'arrow',
        symbolRef: { legendId: symbol.legendId, symbolId: symbol.id },
      })
    } else s.armSymbol(symbol)
    onPicked?.()
  }

  function onPointerDown(e: ReactPointerEvent<HTMLButtonElement>, symbol: LegendSymbol) {
    if (LINE_SHAPES.includes(symbol.shape) || e.button !== 0) return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    dragRef.current = { symbol, start: { x: e.clientX, y: e.clientY }, x: e.clientX, y: e.clientY, active: false }
  }

  function onPointerMove(e: ReactPointerEvent<HTMLButtonElement>) {
    const d = dragRef.current
    if (!d) return
    const active = d.active || Math.hypot(e.clientX - d.start.x, e.clientY - d.start.y) > 8
    dragRef.current = { ...d, x: e.clientX, y: e.clientY, active }
    if (active) setDrag(dragRef.current)
  }

  function onPointerUp(e: ReactPointerEvent<HTMLButtonElement>) {
    const d = dragRef.current
    dragRef.current = null
    setDrag(null)
    if (!d?.active) return
    suppressClick.current = true
    e.preventDefault()
    const s = store.getState()
    const at = clientToPitch(store, pitchFrame(s.doc.pitch), { x: e.clientX, y: e.clientY })
    if (!at) return
    const el = createSymbolElement(d.symbol, at)
    s.commit(addElements(s.doc, [el]), [el.id])
    s.setTool('select')
  }

  if (!legend) return <p className="p-4 text-sm text-muted">{t('board.noSymbols')}</p>
  if (sections.length === 0) return <p className="p-4 text-sm text-muted">{t('board.noSymbols')}</p>

  return (
    <div className="flex flex-col gap-4 p-3">
      {sections.map(({ category, symbols }) => (
        <section key={category.id}>
          <h3 className="mb-1.5 px-1 text-xs font-semibold tracking-wide text-muted uppercase">{category.name}</h3>
          <div className="grid grid-cols-4 gap-1.5 lg:grid-cols-3">
            {symbols.map((symbol) => (
              <button
                key={symbol.id}
                type="button"
                title={symbol.name}
                aria-label={symbol.name}
                aria-pressed={armed?.id === symbol.id}
                onClick={() => {
                  if (suppressClick.current) suppressClick.current = false
                  else pick(symbol)
                }}
                onPointerDown={(e) => onPointerDown(e, symbol)}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={() => {
                  dragRef.current = null
                  setDrag(null)
                }}
                className={cn(
                  'flex touch-none flex-col items-center gap-1 rounded-lg border p-1 text-[11px] leading-tight',
                  armed?.id === symbol.id ? 'border-accent bg-accent-soft' : 'border-transparent hover:bg-surface-2',
                )}
              >
                <SymbolPreview appearance={symbol} className="size-11" />
                <span className="line-clamp-2 w-full text-center">{symbol.name}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
      {drag?.active &&
        createPortal(
          <div className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2 opacity-80" style={{ left: drag.x, top: drag.y }}>
            <SymbolPreview appearance={drag.symbol} className="size-14 rounded-full shadow-lg" />
          </div>,
          document.body,
        )}
    </div>
  )
}
