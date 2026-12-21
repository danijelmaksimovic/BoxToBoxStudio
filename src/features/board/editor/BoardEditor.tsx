import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowLeft, Clapperboard, ImageDown, Maximize, Minus, Pencil, Plus, Redo2, RefreshCw, SlidersHorizontal, Undo2 } from 'lucide-react'
import { t } from '@/i18n'
import { cn } from '@/lib/cn'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { outdatedElementIds, refreshFromLegend, setPitch } from '@/domain/board/document'
import { pitchFrame } from '@/domain/board/geometry'
import { PITCH_TYPES, type Pitch } from '@/domain/board/types'
import type { Legend, LegendDetail } from '@/domain/legend/types'
import { Dialog } from '@/ui/Dialog'
import { IconButton } from '@/ui/IconButton'
import { Menu, type MenuItem } from '@/ui/Menu'
import { showToast } from '@/ui/toast'
import { AnimationBar, AnimationHint, BallControl } from '../animation/AnimationBar'
import { useAnimationEditor } from '../animation/useAnimationEditor'
import { PngExportDialog } from '@/features/export/PngExportDialog'
import { selectionActions } from './actions'
import { BoardCanvas } from './BoardCanvas'
import { finishPolygon, zoomAt } from './interaction'
import { Palette } from './Palette'
import { PropertiesPanel, SelectionActions } from './PropertiesPanel'
import { EditorContext, useEditor, useEditorStore, type EditorStore } from './store'
import { ToolHint, Toolbar } from './Toolbar'

/** Extra content next to the board (exercise form): a tab beside the board on phones, a side panel on desktop. */
export type EditorPanel = { id: string; label: string; content: ReactNode }

type BoardEditorProps = {
  store: EditorStore
  title: string
  /** omitted = title cannot be changed (scratch board) */
  onTitleChange?: (title: string) => void
  legend: LegendDetail | null
  legends?: Legend[]
  legendId: string | null
  onLegendChange?: (id: string) => void
  status?: ReactNode
  backTo: string
  note?: string
  menuItems?: MenuItem[]
  titleLabel?: string
  panels?: EditorPanel[]
}

export function BoardEditor(props: BoardEditorProps) {
  return (
    <EditorContext.Provider value={props.store}>
      <EditorLayout {...props} />
    </EditorContext.Provider>
  )
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable)

function useShortcuts(store: EditorStore, animating: boolean) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (isTyping(e.target) || document.querySelector('dialog[open]')) return
      const s = store.getState()
      const mod = e.ctrlKey || e.metaKey
      const key = e.key.toLowerCase()
      const a = selectionActions(store)
      if (mod && key === 'z') s[e.shiftKey ? 'redo' : 'undo']()
      else if (mod && key === 'y') s.redo()
      // the animation bar handles the other keys in animation mode
      else if (animating) return
      else if (mod && key === 'd') a.duplicate()
      else if (mod && key === 'g') a[e.shiftKey ? 'ungroup' : 'group']()
      else if (mod && key === 'a') a.selectAll()
      else if (key === 'delete' || key === 'backspace') a.remove()
      else if (key === 'escape') {
        if (s.base) s.cancel()
        else if (s.tool !== 'select') s.setTool('select')
        else s.select([])
      } else if (key === 'enter' && s.tool === 'polygon') finishPolygon(store)
      else if (key.startsWith('arrow') && s.selection.length) {
        const step = e.shiftKey ? 2 : 0.5
        const d = { arrowleft: [-step, 0], arrowright: [step, 0], arrowup: [0, -step], arrowdown: [0, step] }[key]
        if (!d) return
        const frame = pitchFrame(s.doc.pitch)
        const o = frame.toPitch({ x: 0, y: 0 })
        const p = frame.toPitch({ x: d[0]!, y: d[1]! })
        a.nudge(p.x - o.x, p.y - o.y)
      } else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [store, animating])
}

const BOARD_TAB = 'board'
const PROPS_TAB = 'props'

/** Which panel is open: on phones board or a panel; on desktop a panel or the element properties (opened while something is selected). */
function usePanelTabs(store: EditorStore, panels: EditorPanel[] | undefined) {
  const [mobileTab, setMobileTab] = useState(BOARD_TAB)
  const [sideTab, setSideTabState] = useState(panels?.[0]?.id ?? PROPS_TAB)
  const lastPanel = useRef(sideTab)
  const setSideTab = (id: string) => {
    if (id !== PROPS_TAB) lastPanel.current = id
    setSideTabState(id)
  }
  useEffect(() => {
    if (!panels?.length) return
    return store.subscribe((state, prev) => {
      if (state.selection.length && !prev.selection.length) setSideTabState(PROPS_TAB)
      else if (!state.selection.length && prev.selection.length) setSideTabState((tab) => (tab === PROPS_TAB ? lastPanel.current : tab))
    })
  }, [store, panels?.length])
  return { mobileTab, setMobileTab, sideTab, setSideTab }
}

function Tabs({ tabs, active, onSelect, className }: { tabs: { id: string; label: string }[]; active: string; onSelect: (id: string) => void; className?: string }) {
  return (
    <div role="tablist" className={cn('flex shrink-0 gap-1 overflow-x-auto border-b border-border bg-surface px-2', className)}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={active === tab.id}
          onClick={() => onSelect(tab.id)}
          className={cn(
            'h-11 shrink-0 border-b-2 px-3 text-sm',
            active === tab.id ? 'border-accent font-semibold text-accent' : 'border-transparent text-muted hover:text-text',
          )}
        >
          {tab.label}
        </button>
      ))}
    </div>
  )
}

function EditorLayout({ store, title, onTitleChange, legend, legends, legendId, onLegendChange, status, backTo, note, menuItems = [], titleLabel, panels }: BoardEditorProps) {
  const canUndo = useEditor((s) => s.past.length > 0)
  const canRedo = useEditor((s) => s.future.length > 0)
  const mode = useEditor((s) => s.mode)
  const hasSelection = useEditor((s) => s.selection.length > 0)
  const elements = useEditor((s) => s.doc.elements)
  const pitch = useEditor((s) => s.doc.pitch)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [propsOpen, setPropsOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [pngOpen, setPngOpen] = useState(false)
  const frame = useMemo(() => pitchFrame(pitch), [pitch])
  const isDesktop = useMediaQuery('(min-width: 1024px)')
  const { mobileTab, setMobileTab, sideTab, setSideTab } = usePanelTabs(store, panels)
  const mobilePanel = panels && !isDesktop ? panels.find((p) => p.id === mobileTab) : undefined
  const [animating, setAnimating] = useState(false)
  const anim = useAnimationEditor(store, animating)
  /** the store the canvas works on: the board, or the board at the selected animation step */
  const canvasStore = animating ? anim.stepStore : store
  useShortcuts(store, animating)

  const outdated = useMemo(() => (legend ? outdatedElementIds({ ...store.getState().doc, elements }, legend).length : 0), [elements, legend, store])

  // new text on a phone: open the properties sheet so the text can be typed right away
  useEffect(
    () =>
      store.subscribe((state, prev) => {
        if (state.editingTextId && !prev.editingTextId && !matchMedia('(min-width: 1024px)').matches) setPropsOpen(true)
      }),
    [store],
  )

  const s = store.getState()
  const modeItems: MenuItem[] = [
    {
      label: `${t('board.mode')}: ${mode === 'simple' ? t('board.modeAdvanced') : t('board.modeSimple')}`,
      onSelect: () => s.setMode(mode === 'simple' ? 'advanced' : 'simple'),
    },
  ]

  return (
    <main className="fixed inset-0 flex flex-col bg-bg pt-[env(safe-area-inset-top)]">
      <header className="flex h-14 shrink-0 items-center gap-1 border-b border-border bg-surface px-1.5 sm:px-3">
        <Link to={backTo} aria-label={t('board.back')} title={t('board.back')} className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-surface-2">
          <ArrowLeft className="size-5" aria-hidden="true" />
        </Link>
        {onTitleChange ? (
          <input
            aria-label={titleLabel ?? t('board.titleLabel')}
            value={title}
            maxLength={120}
            onChange={(e) => onTitleChange(e.target.value)}
            className="h-10 min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-2 font-semibold hover:border-border focus:border-border"
          />
        ) : (
          <h1 className="min-w-0 flex-1 truncate px-2 font-semibold">{title}</h1>
        )}
        {status}
        <IconButton label={t('board.undo')} icon={<Undo2 className="size-5" />} disabled={!canUndo} onClick={() => s.undo()} />
        <IconButton label={t('board.redo')} icon={<Redo2 className="size-5" />} disabled={!canRedo} onClick={() => s.redo()} />
        <IconButton
          label={animating ? t('board.animation.drawMode') : t('board.animation.mode')}
          aria-pressed={animating}
          icon={animating ? <Pencil className="size-5" /> : <Clapperboard className="size-5" />}
          onClick={() => setAnimating((a) => !a)}
          className={cn(animating && 'bg-accent-soft text-accent')}
        />
        <div role="group" aria-label={t('board.mode')} className={cn('mx-1 hidden rounded-lg bg-surface-2 p-0.5 text-sm', !animating && 'md:flex')}>
          {(['simple', 'advanced'] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => s.setMode(m)}
              className={cn('h-9 rounded-md px-3', mode === m ? 'bg-surface font-medium shadow-sm' : 'text-muted')}
            >
              {m === 'simple' ? t('board.modeSimple') : t('board.modeAdvanced')}
            </button>
          ))}
        </div>
        <IconButton label={t('board.settings')} icon={<SlidersHorizontal className="size-5" />} onClick={() => setSettingsOpen(true)} className="hidden sm:inline-flex" />
        <Menu
          label={t('common.actions')}
          items={[
            ...modeItems,
            { label: t('board.settings'), icon: <SlidersHorizontal className="size-4" />, onSelect: () => setSettingsOpen(true) },
            { label: t('export.exportImage'), icon: <ImageDown className="size-4" />, onSelect: () => setPngOpen(true) },
            ...menuItems,
          ]}
        />
      </header>

      {panels && !isDesktop && (
        <Tabs
          tabs={[{ id: BOARD_TAB, label: t('exercises.tabs.board') }, ...panels]}
          active={mobileTab}
          onSelect={setMobileTab}
        />
      )}
      {note && <div role="note" className="shrink-0 border-b border-border bg-surface-2 px-4 py-1.5 text-center text-xs text-muted">{note}</div>}
      {outdated > 0 && (
        <div role="status" className="flex shrink-0 items-center justify-center gap-3 border-b border-border bg-warning/15 px-3 py-1.5 text-sm">
          <span>{t('board.outdated', { count: outdated })}</span>
          <button
            type="button"
            onClick={() => {
              if (!legend) return
              s.commit(refreshFromLegend(store.getState().doc, legend))
              showToast(t('board.refreshed'))
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-surface px-3 font-medium shadow-sm"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            {t('board.refresh')}
          </button>
        </div>
      )}

      <div className="relative flex min-h-0 flex-1">
        <aside aria-label={t('board.symbols')} className={cn('hidden w-64 shrink-0 overflow-y-auto border-r border-border bg-surface', !animating && 'lg:block')}>
          <Palette legend={legend} />
        </aside>
        <div className="relative min-w-0 flex-1 bg-surface-2">
          <EditorContext.Provider value={canvasStore}>
            <BoardCanvas key={animating ? 'animation' : 'board'} />
          </EditorContext.Provider>
          <div className="pointer-events-none absolute inset-x-0 top-2 flex justify-center px-2">{animating ? <AnimationHint anim={anim} /> : <ToolHint />}</div>
          {animating && (
            <div className="absolute bottom-2 left-2 max-w-[calc(100%-4.5rem)]">
              <BallControl anim={anim} legend={legend} />
            </div>
          )}
          {/* floating, so the board does not move when the selection changes */}
          {hasSelection && !animating && (
            <div className="absolute bottom-2 left-2 flex max-w-[calc(100%-4.5rem)] items-center gap-1 rounded-xl border border-border bg-surface px-1 shadow-md lg:hidden">
              <SelectionActions compact />
              <button type="button" onClick={() => setPropsOpen(true)} className="h-11 shrink-0 rounded-lg px-2 text-sm font-medium text-accent">
                {t('board.properties')}
              </button>
            </div>
          )}
          <div className="absolute right-2 bottom-2 flex flex-col rounded-xl border border-border bg-surface shadow-md">
            <IconButton label={t('board.zoomIn')} icon={<Plus className="size-5" />} onClick={() => zoomAt(canvasStore, frame, 1.4)} />
            <IconButton label={t('board.zoomOut')} icon={<Minus className="size-5" />} onClick={() => zoomAt(canvasStore, frame, 1 / 1.4)} />
            <IconButton label={t('board.fit')} icon={<Maximize className="size-5" />} onClick={() => canvasStore.getState().fit()} />
          </div>
        </div>
        {panels ? (
          isDesktop && (
            <aside className="flex w-[26rem] shrink-0 flex-col border-l border-border bg-surface xl:w-[30rem]">
              <Tabs
                tabs={animating ? panels : [...panels, { id: PROPS_TAB, label: t('exercises.tabs.properties') }]}
                active={animating && sideTab === PROPS_TAB ? panels[0]!.id : sideTab}
                onSelect={setSideTab}
              />
              <div role="tabpanel" className="min-h-0 flex-1 overflow-y-auto p-4">
                {sideTab === PROPS_TAB && !animating ? <PropertiesPanel /> : (panels.find((p) => p.id === sideTab) ?? panels[0])?.content}
              </div>
            </aside>
          )
        ) : (
          <aside aria-label={t('board.properties')} className={cn('hidden w-72 shrink-0 overflow-y-auto border-l border-border bg-surface', !animating && 'lg:block')}>
            <PropertiesPanel />
          </aside>
        )}
        {mobilePanel && (
          <div role="tabpanel" className="absolute inset-0 z-20 overflow-y-auto bg-bg p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            {mobilePanel.content}
          </div>
        )}
      </div>

      <div className={cn('shrink-0 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] lg:flex lg:justify-center', mobilePanel && 'hidden')}>
        {animating ? <AnimationBar anim={anim} /> : <Toolbar onSymbols={() => setPaletteOpen(true)} />}
      </div>

      <Dialog open={paletteOpen} onClose={() => setPaletteOpen(false)} title={t('board.symbols')}>
        <Palette legend={legend} onPicked={() => setPaletteOpen(false)} />
      </Dialog>
      <Dialog open={propsOpen && hasSelection} onClose={() => setPropsOpen(false)} title={t('board.properties')}>
        <PropertiesPanel />
      </Dialog>
      <PngExportDialog open={pngOpen} onClose={() => setPngOpen(false)} document={() => store.getState().doc} title={title} />
      <Dialog open={settingsOpen} onClose={() => setSettingsOpen(false)} title={t('board.settings')}>
        <PitchSettings legends={legends} legendId={legendId} onLegendChange={onLegendChange} />
      </Dialog>
    </main>
  )
}

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
            className={cn('h-10 rounded-lg border px-3 text-sm', value === o.value ? 'border-accent bg-accent-soft font-medium text-accent' : 'border-border hover:bg-surface-2')}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

function PitchSettings({ legends, legendId, onLegendChange }: Pick<BoardEditorProps, 'legends' | 'legendId' | 'onLegendChange'>) {
  const store = useEditorStore()
  const pitch = useEditor((s) => s.doc.pitch)
  const update = (patch: Partial<Pitch>) => {
    const s = store.getState()
    s.commit(setPitch(s.doc, patch))
    s.fit()
  }
  const size = (key: 'lengthM' | 'widthM', label: string) => (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-medium">{label}</span>
      <input
        type="number"
        inputMode="decimal"
        min={5}
        max={120}
        defaultValue={pitch[key]}
        onBlur={(e) => {
          const v = e.target.valueAsNumber
          if (Number.isFinite(v)) update({ [key]: Math.min(120, Math.max(5, v)) })
        }}
        className="h-11 rounded-lg border border-border bg-surface px-3"
      />
    </label>
  )
  return (
    <div className="flex flex-col gap-5">
      <Segmented label={t('board.pitch.type')} value={pitch.type} options={PITCH_TYPES.map((v) => ({ value: v, label: t(`board.pitch.${v}`) }))} onChange={(type) => update({ type })} />
      {pitch.type === 'blank' && (
        <div className="grid grid-cols-2 gap-3">
          {size('lengthM', t('board.pitch.length'))}
          {size('widthM', t('board.pitch.width'))}
        </div>
      )}
      <Segmented
        label={t('board.pitch.orientation')}
        value={pitch.orientation}
        options={[
          { value: 'horizontal', label: t('board.pitch.horizontal') },
          { value: 'vertical', label: t('board.pitch.vertical') },
        ]}
        onChange={(orientation) => update({ orientation })}
      />
      <Segmented
        label={t('board.pitch.surface')}
        value={pitch.surface}
        options={[
          { value: 'grass', label: t('board.pitch.grass') },
          { value: 'plain', label: t('board.pitch.plain') },
        ]}
        onChange={(surface) => update({ surface })}
      />
      {legends && onLegendChange && (
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">{t('board.legend')}</span>
          <select value={legendId ?? ''} onChange={(e) => onLegendChange(e.target.value)} className="h-11 rounded-lg border border-border bg-surface px-3">
            {legends.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  )
}
