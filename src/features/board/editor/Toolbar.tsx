import type { ReactNode } from 'react'
import { Check, Circle, Hash, MousePointer2, Pentagon, Shapes, Square, Type, X } from 'lucide-react'
import { t } from '@/i18n'
import { cn } from '@/lib/cn'
import { finishPolygon } from './interaction'
import { SIMPLE_TOOLS, useEditor, useEditorStore, type Tool } from './store'

function ArrowIcon({ dashed, curved, plain }: { dashed?: boolean; curved?: boolean; plain?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
      <path d={curved ? 'M4 19 Q6 6 18 7' : 'M4 20 L18 6'} strokeDasharray={dashed ? '3 3' : undefined} />
      {!plain && <path d="M11 5 L19 5 L19 13" />}
      {plain && <circle cx={4} cy={20} r={1.5} fill="currentColor" />}
    </svg>
  )
}

function PathIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
      <path d="M3 18 C7 10 10 20 13 12 S18 6 20 6" />
      <path d="M16 4 L20.5 5.5 L19 10" />
    </svg>
  )
}

const ICONS: Record<Exclude<Tool, 'place'>, ReactNode> = {
  select: <MousePointer2 className="size-5" aria-hidden="true" />,
  arrow: <ArrowIcon />,
  dashedArrow: <ArrowIcon dashed />,
  passLine: <ArrowIcon plain />,
  curvedArrow: <ArrowIcon curved />,
  freehand: <PathIcon />,
  rect: <Square className="size-5" aria-hidden="true" />,
  ellipse: <Circle className="size-5" aria-hidden="true" />,
  polygon: <Pentagon className="size-5" aria-hidden="true" />,
  text: <Type className="size-5" aria-hidden="true" />,
  step: <Hash className="size-5" aria-hidden="true" />,
}

const ALL_TOOLS = Object.keys(ICONS) as Exclude<Tool, 'place'>[]

/** Bottom tool strip. `onSymbols` opens the palette sheet on small screens. */
export function Toolbar({ onSymbols }: { onSymbols: () => void }) {
  const store = useEditorStore()
  const tool = useEditor((s) => s.tool)
  const mode = useEditor((s) => s.mode)
  const tools = mode === 'simple' ? ALL_TOOLS.filter((x) => SIMPLE_TOOLS.includes(x)) : ALL_TOOLS

  return (
    <div role="toolbar" aria-label={t('board.canvas')} className="flex items-center gap-1 overflow-x-auto px-2 py-1.5">
      <button
        type="button"
        onClick={onSymbols}
        className={cn(
          'inline-flex h-11 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-medium lg:hidden',
          tool === 'place' ? 'bg-accent text-accent-fg' : 'bg-surface-2',
        )}
      >
        <Shapes className="size-5" aria-hidden="true" />
        {t('board.symbols')}
      </button>
      <span className="mx-1 h-7 w-px shrink-0 bg-border lg:hidden" />
      {tools.map((name) => (
        <button
          key={name}
          type="button"
          title={t(`board.tools.${name}`)}
          aria-label={t(`board.tools.${name}`)}
          aria-pressed={tool === name}
          onClick={() => store.getState().setTool(name)}
          className={cn(
            'inline-flex size-11 shrink-0 items-center justify-center rounded-lg transition-colors',
            tool === name ? 'bg-accent text-accent-fg' : 'text-text hover:bg-surface-2',
          )}
        >
          {ICONS[name]}
        </button>
      ))}
    </div>
  )
}

/** Hint above the board for the active tool (and finish/cancel for polygons and placing). */
export function ToolHint() {
  const store = useEditorStore()
  const tool = useEditor((s) => s.tool)
  const armed = useEditor((s) => s.armedSymbol)
  const draft = useEditor((s) => s.draft)
  if (tool === 'select') return null
  const text =
    tool === 'place' && armed
      ? t('board.placeHint', { name: armed.name })
      : tool === 'polygon'
        ? t('board.polygonHint')
        : tool === 'text' || tool === 'step'
          ? t('board.tapHint')
          : t('board.drawHint')
  const canFinish = tool === 'polygon' && draft?.type === 'polygon' && draft.points.length >= 3
  return (
    <div role="status" className="pointer-events-auto flex max-w-full items-center gap-2 rounded-full bg-nav/90 py-1 pr-1 pl-4 text-sm text-nav-fg shadow-lg">
      <span className="truncate">{text}</span>
      {canFinish && (
        <button type="button" onClick={() => finishPolygon(store)} className="inline-flex h-9 items-center gap-1 rounded-full bg-accent px-3 font-medium text-accent-fg">
          <Check className="size-4" aria-hidden="true" />
          {t('board.finish')}
        </button>
      )}
      <button
        type="button"
        aria-label={t('board.stopTool')}
        title={t('board.stopTool')}
        onClick={() => store.getState().setTool('select')}
        className="inline-flex size-9 items-center justify-center rounded-full hover:bg-nav-active"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  )
}
