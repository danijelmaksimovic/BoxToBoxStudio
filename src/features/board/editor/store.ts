import { createContext, useContext } from 'react'
import { createStore, useStore, type StoreApi } from 'zustand'
import type { LegendSymbol, LineStyle } from '@/domain/legend/types'
import { pitchFrame } from '@/domain/board/geometry'
import type { BoardDocument, LinePath, LineSemantic, Point } from '@/domain/board/types'

export const DRAW_TOOLS = ['arrow', 'dashedArrow', 'passLine', 'curvedArrow', 'freehand', 'rect', 'ellipse', 'polygon', 'text', 'step'] as const
export type DrawTool = (typeof DRAW_TOOLS)[number]
export type Tool = 'select' | 'place' | DrawTool
export type EditorMode = 'simple' | 'advanced'

export const SIMPLE_TOOLS: Tool[] = ['select', 'arrow', 'dashedArrow', 'text']

export type LineSpec = {
  path: LinePath
  lineStyle: LineStyle
  semantic: LineSemantic
  color: string
  width: number
  arrowEnd: boolean
  symbolRef?: { legendId: string; symbolId: string }
}

export const LINE_TOOLS: Partial<Record<DrawTool, LineSpec>> = {
  arrow: { path: 'straight', lineStyle: 'solid', semantic: 'generic', color: '#FACC15', width: 3, arrowEnd: true },
  dashedArrow: { path: 'straight', lineStyle: 'dashed', semantic: 'run', color: '#FFFFFF', width: 3, arrowEnd: true },
  passLine: { path: 'straight', lineStyle: 'solid', semantic: 'pass', color: '#FFFFFF', width: 3, arrowEnd: true },
  curvedArrow: { path: 'curved', lineStyle: 'solid', semantic: 'generic', color: '#FFFFFF', width: 3, arrowEnd: true },
  freehand: { path: 'freehand', lineStyle: 'solid', semantic: 'dribble', color: '#FFFFFF', width: 3, arrowEnd: true },
}

export type View = { x: number; y: number; w: number; h: number }

/** Previews that are not part of the document (display coordinates for the marquee, pitch for polygons). */
export type Draft = { type: 'marquee'; from: Point; to: Point } | { type: 'polygon'; points: Point[]; cursor: Point | null } | null

export type EditorState = {
  doc: BoardDocument
  past: BoardDocument[]
  future: BoardDocument[]
  /** document at the start of a continuous change (drag, typing); null when idle */
  base: BoardDocument | null
  selection: string[]
  tool: Tool
  /** symbol placed by the 'place' tool, or line style taken from a legend line symbol */
  armedSymbol: LegendSymbol | null
  armedLine: LineSpec | null
  mode: EditorMode
  view: View
  draft: Draft
  editingTextId: string | null
  /** the SVG element of the canvas (for converting screen positions, e.g. palette drag) */
  canvas: SVGSVGElement | null
}

type Actions = {
  /** One undoable change. */
  commit: (doc: BoardDocument, selection?: string[]) => void
  begin: () => void
  preview: (doc: BoardDocument) => void
  end: () => void
  cancel: () => void
  undo: () => void
  redo: () => void
  select: (ids: string[]) => void
  setTool: (tool: Tool) => void
  armSymbol: (symbol: LegendSymbol) => void
  armLine: (spec: LineSpec) => void
  setMode: (mode: EditorMode) => void
  setView: (view: View) => void
  setDraft: (draft: Draft) => void
  setEditingText: (id: string | null) => void
  fit: () => void
  reset: (doc: BoardDocument) => void
}

export type EditorStore = StoreApi<EditorState & Actions>

const HISTORY_LIMIT = 100
const MODE_KEY = 'btb.boardMode'

export function fitView(doc: BoardDocument, margin = 3): View {
  const frame = pitchFrame(doc.pitch)
  return { x: -margin, y: -margin, w: frame.width + margin * 2, h: frame.height + margin * 2 }
}

function storedMode(): EditorMode {
  try {
    return localStorage.getItem(MODE_KEY) === 'simple' ? 'simple' : 'advanced'
  } catch {
    return 'advanced'
  }
}

export function createEditorStore(doc: BoardDocument): EditorStore {
  return createStore<EditorState & Actions>()((set, get) => ({
    doc,
    past: [],
    future: [],
    base: null,
    selection: [],
    tool: 'select',
    armedSymbol: null,
    armedLine: null,
    mode: storedMode(),
    view: fitView(doc),
    draft: null,
    editingTextId: null,
    canvas: null,

    commit: (next, selection) => {
      const { doc: current, past } = get()
      if (next === current) return
      set({
        doc: next,
        past: [...past, current].slice(-HISTORY_LIMIT),
        future: [],
        base: null,
        ...(selection ? { selection } : {}),
      })
    },
    begin: () => {
      if (!get().base) set({ base: get().doc })
    },
    preview: (next) => set({ doc: next }),
    end: () => {
      const { base, doc: current, past } = get()
      if (!base) return
      set(base === current ? { base: null } : { base: null, past: [...past, base].slice(-HISTORY_LIMIT), future: [] })
    },
    cancel: () => {
      const { base } = get()
      if (base) set({ doc: base, base: null })
      set({ draft: null })
    },
    undo: () => {
      const { past, doc: current, future } = get()
      const previous = past.at(-1)
      if (!previous) return
      set({ doc: previous, past: past.slice(0, -1), future: [current, ...future], selection: [], base: null })
    },
    redo: () => {
      const { past, doc: current, future } = get()
      const next = future[0]
      if (!next) return
      set({ doc: next, past: [...past, current], future: future.slice(1), selection: [], base: null })
    },
    select: (ids) => set({ selection: ids }),
    setTool: (tool) => set({ tool, draft: null, ...(tool === 'place' ? {} : { armedSymbol: null }), ...(tool === 'select' ? { armedLine: null } : {}) }),
    armSymbol: (symbol) => set({ tool: 'place', armedSymbol: symbol, armedLine: null, draft: null, selection: [] }),
    armLine: (spec) => set({ tool: spec.path === 'curved' ? 'curvedArrow' : 'arrow', armedLine: spec, armedSymbol: null, draft: null }),
    setMode: (mode) => {
      try {
        localStorage.setItem(MODE_KEY, mode)
      } catch {
        // private mode – the choice is just not remembered
      }
      set({ mode, tool: 'select', armedLine: null, armedSymbol: null, draft: null })
    },
    setView: (view) => set({ view }),
    setDraft: (draft) => set({ draft }),
    setEditingText: (id) => set({ editingTextId: id }),
    fit: () => set({ view: fitView(get().doc) }),
    reset: (next) => set({ doc: next, past: [], future: [], base: null, selection: [], view: fitView(next), draft: null }),
  }))
}

export const EditorContext = createContext<EditorStore | null>(null)

export function useEditorStore(): EditorStore {
  const store = useContext(EditorContext)
  if (!store) throw new Error('EditorContext missing')
  return store
}

export function useEditor<T>(selector: (state: EditorState & Actions) => T): T {
  return useStore(useEditorStore(), selector)
}
