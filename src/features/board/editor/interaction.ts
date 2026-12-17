import { useEffect, useRef, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import { addElements, createSymbolElement, expandToGroups, newId, nextStepValue, updateElements } from '@/domain/board/document'
import { distance, moveElement, rotatePoint, round, simplifyPath, type PitchFrame } from '@/domain/board/geometry'
import type { BoardElement, LineElement, Point, ZoneElement } from '@/domain/board/types'
import { clientToDisplay, displayFrame, elementsInBox, unitsPerPixel } from './frames'
import { LINE_TOOLS, useEditorStore, type EditorStore, type LineSpec, type View } from './store'

type Client = { x: number; y: number }

type Gesture =
  | { type: 'move'; start: Point; client: Client; ids: string[]; moved: boolean; collapseTo: string[] | null }
  | { type: 'marquee'; start: Point; client: Client; additive: boolean; moved: boolean }
  | { type: 'pan'; client: Client; view: View }
  | { type: 'pinch'; view: View; distance: number; anchor: Point }
  | { type: 'rotate'; el: BoardElement; center: Point; startAngle: number }
  | { type: 'resize'; el: BoardElement; dx0: number; dy0: number }
  | { type: 'point'; el: BoardElement; index: number }
  | { type: 'draw'; kind: 'line' | 'rect' | 'ellipse'; spec: LineSpec | null; start: Point; points: Point[]; id: string | null }
  | { type: 'tap'; client: Client; at: Point }

const LONG_PRESS_MS = 450
const TAP_SLOP_PX = 6
const MIN_DRAW_M = 0.4

const angleDeg = (p: Point, c: Point) => (Math.atan2(p.y - c.y, p.x - c.x) * 180) / Math.PI + 90
const normalize = (deg: number) => round(((((deg + 180) % 360) + 360) % 360) - 180, 1)

function snapAngle(deg: number, fine: boolean): number {
  if (fine) return Math.round(deg / 15) * 15
  const nearest = Math.round(deg / 90) * 90
  return Math.abs(deg - nearest) < 4 ? nearest : Math.round(deg)
}

export function zoomLimits(frame: PitchFrame) {
  return { min: frame.width / 12, max: frame.width * 3 }
}

/** View of width w whose display point `anchor` appears under the screen point `client`. */
export function placeView(anchor: Point, client: Client, w: number, h: number, rect: DOMRect): View {
  const k = Math.min(rect.width / w, rect.height / h) || 1
  return {
    x: anchor.x - (client.x - rect.left - (rect.width - w * k) / 2) / k,
    y: anchor.y - (client.y - rect.top - (rect.height - h * k) / 2) / k,
    w,
    h,
  }
}

export function zoomAt(store: EditorStore, frame: PitchFrame, factor: number, client?: Client) {
  const { view, canvas } = store.getState()
  if (!canvas) return
  const rect = canvas.getBoundingClientRect()
  const at = client ?? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
  const { min, max } = zoomLimits(frame)
  const w = Math.min(max, Math.max(min, view.w / factor))
  store.getState().setView(placeView(clientToDisplay(at, view, rect), at, w, (view.h * w) / view.w, rect))
}

/** Screen position → pitch metres, or null when outside the canvas. */
export function clientToPitch(store: EditorStore, frame: PitchFrame, client: Client): Point | null {
  const { view, canvas } = store.getState()
  if (!canvas) return null
  const rect = canvas.getBoundingClientRect()
  if (client.x < rect.left || client.x > rect.right || client.y < rect.top || client.y > rect.bottom) return null
  const p = frame.toPitch(clientToDisplay(client, view, rect))
  return { x: round(p.x, 2), y: round(p.y, 2) }
}

function buildLine(spec: LineSpec, id: string, points: Point[]): LineElement {
  return {
    id,
    kind: 'line',
    path: spec.path,
    points,
    semantic: spec.semantic,
    lineStyle: spec.lineStyle,
    color: spec.color,
    width: spec.width,
    arrowStart: false,
    arrowEnd: spec.arrowEnd,
    ...(spec.symbolRef ? { symbolRef: spec.symbolRef } : {}),
  }
}

function curvedPoints(a: Point, b: Point): Point[] {
  const len = distance(a, b) || 1
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
  const bend = len * 0.25
  return [a, { x: round(mid.x - ((b.y - a.y) / len) * bend), y: round(mid.y + ((b.x - a.x) / len) * bend) }, b]
}

export function defaultZone(id: string, shape: ZoneElement['shape'], points: Point[]): ZoneElement {
  return { id, kind: 'zone', shape, points, rotation: 0, fill: '#FACC15', fillOpacity: 0.25, stroke: '#FACC15', lineStyle: 'dashed' }
}

function scalePoints(points: Point[], center: Point, factor: number) {
  return points.map((p) => ({ x: round(center.x + (p.x - center.x) * factor, 3), y: round(center.y + (p.y - center.y) * factor, 3) }))
}

export function finishPolygon(store: EditorStore) {
  const s = store.getState()
  if (s.draft?.type !== 'polygon' || s.draft.points.length < 3) return
  const zone = defaultZone(newId(), 'polygon', s.draft.points)
  s.commit(addElements(s.doc, [zone]), [zone.id])
  s.setDraft(null)
  s.setTool('select')
}

/** Pointer handling for the board: select/move, handles, drawing tools, marquee, pan and pinch-zoom. */
export function useBoardPointer(svgRef: RefObject<SVGSVGElement | null>, frame: PitchFrame) {
  const store = useEditorStore()
  const pointers = useRef(new Map<number, Client>())
  const gesture = useRef<Gesture | null>(null)
  const timer = useRef<number | null>(null)
  const space = useRef(false)

  useEffect(() => {
    const typing = (e: KeyboardEvent) => e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !typing(e)) {
        space.current = true
        e.preventDefault()
      }
    }
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') space.current = false
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [])

  // wheel / trackpad zoom (non-passive, so the page does not scroll)
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      zoomAt(store, frame, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), { x: e.clientX, y: e.clientY })
    }
    svg.addEventListener('wheel', wheel, { passive: false })
    return () => svg.removeEventListener('wheel', wheel)
  }, [svgRef, store, frame])

  const clearTimer = () => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
  }

  const rect = () => svgRef.current!.getBoundingClientRect()
  const display = (c: Client) => clientToDisplay(c, store.getState().view, rect())
  const pitch = (c: Client) => {
    const p = frame.toPitch(display(c))
    return { x: round(p.x), y: round(p.y) }
  }

  function startPinch() {
    clearTimer()
    store.getState().cancel()
    const [a, b] = [...pointers.current.values()]
    if (!a || !b) return
    const view = store.getState().view
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    gesture.current = { type: 'pinch', view, distance: Math.max(1, distance(a, b)), anchor: clientToDisplay(mid, view, rect()) }
  }

  function onPointerDown(e: ReactPointerEvent<SVGSVGElement>) {
    if (e.pointerType === 'mouse' && e.button === 2) return
    const client = { x: e.clientX, y: e.clientY }
    e.currentTarget.setPointerCapture?.(e.pointerId)
    pointers.current.set(e.pointerId, client)
    if (pointers.current.size === 2) return startPinch()
    if (pointers.current.size > 2) return

    const s = store.getState()
    if (e.button === 1 || space.current) {
      gesture.current = { type: 'pan', client, view: s.view }
      return
    }
    const target = e.target as Element
    const handle = target.closest('[data-handle]')?.getAttribute('data-handle')
    const hitId = target.closest('[data-id]')?.getAttribute('data-id') ?? null
    const p = pitch(client)
    const d = display(client)

    if (s.tool === 'select') {
      const selected = s.selection.length === 1 ? s.doc.elements.find((el) => el.id === s.selection[0]) : undefined
      if (handle && selected) {
        s.begin()
        if (handle === 'rotate') {
          const center = displayFrame(selected, frame).center
          gesture.current = { type: 'rotate', el: selected, center, startAngle: angleDeg(d, center) }
        } else if (handle === 'resize') {
          // sizes change relative to where the handle was grabbed (it sits outside small symbols)
          const f = displayFrame(selected, frame)
          const local = rotatePoint(d, f.center, -f.rotation)
          gesture.current = { type: 'resize', el: selected, dx0: Math.abs(local.x - f.center.x), dy0: Math.abs(local.y - f.center.y) }
        }
        else gesture.current = { type: 'point', el: selected, index: Number(handle.replace('point-', '')) }
        return
      }
      const additive = e.shiftKey || e.ctrlKey || e.metaKey
      if (hitId) {
        const group = expandToGroups(s.doc, [hitId])
        if (additive) {
          const all = group.every((id) => s.selection.includes(id))
          s.select(all ? s.selection.filter((id) => !group.includes(id)) : [...new Set([...s.selection, ...group])])
          return
        }
        const before = s.selection
        const wasSelected = before.includes(hitId)
        const selection = wasSelected ? before : group
        if (!wasSelected) s.select(selection)
        const locked = new Set(s.doc.elements.filter((el) => el.locked).map((el) => el.id))
        gesture.current = {
          type: 'move',
          start: p,
          client,
          ids: selection.filter((id) => !locked.has(id)),
          moved: false,
          collapseTo: wasSelected && before.length > group.length ? group : null,
        }
        if (e.pointerType !== 'mouse') {
          // long press = add to / remove from selection
          timer.current = window.setTimeout(() => {
            const g = gesture.current
            if (g?.type !== 'move' || g.moved) return
            gesture.current = null
            const inBefore = group.every((id) => before.includes(id))
            store.getState().select(inBefore && wasSelected ? before.filter((id) => !group.includes(id)) : [...new Set([...before, ...group])])
            navigator.vibrate?.(15)
          }, LONG_PRESS_MS)
        }
        return
      }
      gesture.current = { type: 'marquee', start: d, client, additive, moved: false }
      return
    }

    if (s.tool === 'polygon') {
      const draft = s.draft?.type === 'polygon' ? s.draft : null
      const first = draft?.points[0]
      const upp = unitsPerPixel(s.view, rect())
      if (draft && first && draft.points.length >= 3 && distance(frame.toDisplay(first), d) < 14 * upp) return finishPolygon(store)
      const last = draft?.points.at(-1)
      if (last && distance(last, p) < 0.2) return
      s.setDraft({ type: 'polygon', points: [...(draft?.points ?? []), p], cursor: p })
      return
    }

    const spec = s.armedLine ?? LINE_TOOLS[s.tool as keyof typeof LINE_TOOLS] ?? null
    if (spec) {
      gesture.current = { type: 'draw', kind: 'line', spec, start: p, points: [p], id: null }
      return
    }
    if (s.tool === 'rect' || s.tool === 'ellipse') {
      gesture.current = { type: 'draw', kind: s.tool, spec: null, start: p, points: [p], id: null }
      return
    }
    gesture.current = { type: 'tap', client, at: p }
  }

  function onPointerMove(e: ReactPointerEvent<SVGSVGElement>) {
    const client = { x: e.clientX, y: e.clientY }
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, client)
    const s = store.getState()
    const g = gesture.current

    if (!g) {
      if (s.tool === 'polygon' && s.draft?.type === 'polygon') s.setDraft({ ...s.draft, cursor: pitch(client) })
      return
    }

    switch (g.type) {
      case 'pinch': {
        const [a, b] = [...pointers.current.values()]
        if (!a || !b) return
        const { min, max } = zoomLimits(frame)
        const w = Math.min(max, Math.max(min, (g.view.w * g.distance) / Math.max(1, distance(a, b))))
        s.setView(placeView(g.anchor, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, w, (g.view.h * w) / g.view.w, rect()))
        return
      }
      case 'pan': {
        const k = unitsPerPixel(g.view, rect())
        s.setView({ ...g.view, x: g.view.x - (client.x - g.client.x) * k, y: g.view.y - (client.y - g.client.y) * k })
        return
      }
      case 'move': {
        if (!g.moved && distance(client, g.client) < TAP_SLOP_PX) return
        clearTimer()
        if (!g.moved) {
          g.moved = true
          s.begin()
        }
        const p = pitch(client)
        const base = store.getState().base ?? s.doc
        s.preview(updateElements(base, g.ids, (el) => moveElement(el, p.x - g.start.x, p.y - g.start.y)))
        return
      }
      case 'marquee': {
        if (!g.moved && distance(client, g.client) < TAP_SLOP_PX) return
        g.moved = true
        s.setDraft({ type: 'marquee', from: g.start, to: display(client) })
        return
      }
      case 'rotate': {
        const a = angleDeg(display(client), g.center)
        const base = s.base ?? s.doc
        const el = g.el
        let next: BoardElement
        if (el.kind === 'line' || (el.kind === 'zone' && el.shape === 'polygon')) {
          const delta = snapAngle(a - g.startAngle, e.shiftKey)
          const c = frame.toPitch(g.center)
          next = { ...el, points: el.points.map((pt) => rotatePoint(pt, c, delta)).map((pt) => ({ x: round(pt.x, 3), y: round(pt.y, 3) })) }
        } else if (el.kind === 'step') return
        else next = { ...el, rotation: normalize(snapAngle(a, e.shiftKey)) }
        s.preview(updateElements(base, [el.id], () => next))
        return
      }
      case 'resize': {
        const el = g.el
        const f = displayFrame(el, frame)
        const local = rotatePoint(display(client), f.center, -f.rotation)
        const dx = Math.abs(local.x - f.center.x)
        const dy = Math.abs(local.y - f.center.y)
        const ratio = Math.hypot(dx, dy) / Math.max(0.01, Math.hypot(g.dx0, g.dy0))
        let next: BoardElement = el
        if (el.kind === 'symbol') next = { ...el, scale: round(Math.min(6, Math.max(0.2, el.scale * ratio))) }
        else if (el.kind === 'text') next = { ...el, fontSize: round(Math.min(15, Math.max(0.5, el.fontSize * ratio))) }
        else if (el.kind === 'zone' && el.shape !== 'polygon') {
          const w = Math.max(0.25, f.halfWidth + dx - g.dx0)
          const h = Math.max(0.25, f.halfHeight + dy - g.dy0)
          const hw = frame.vertical ? h : w
          const hh = frame.vertical ? w : h
          const c = frame.toPitch(f.center)
          next = { ...el, points: [{ x: round(c.x - hw), y: round(c.y - hh) }, { x: round(c.x + hw), y: round(c.y + hh) }] }
        } else if (el.kind === 'line' || el.kind === 'zone') next = { ...el, points: scalePoints(el.points, frame.toPitch(f.center), Math.max(0.1, ratio)) }
        s.preview(updateElements(s.base ?? s.doc, [el.id], () => next))
        return
      }
      case 'point': {
        const el = g.el
        if (el.kind !== 'line' && el.kind !== 'zone') return
        const p = pitch(client)
        s.preview(updateElements(s.base ?? s.doc, [el.id], () => ({ ...el, points: el.points.map((pt, i) => (i === g.index ? p : pt)) })))
        return
      }
      case 'draw': {
        const p = pitch(client)
        if (!g.id && distance(p, g.start) < MIN_DRAW_M) return
        if (!g.id) {
          g.id = newId()
          s.begin()
        }
        const base = store.getState().base ?? s.doc
        let el: BoardElement
        if (g.kind === 'line' && g.spec) {
          if (g.spec.path === 'freehand') {
            if (distance(g.points.at(-1)!, p) >= 0.3) g.points.push(p)
            el = buildLine(g.spec, g.id, g.points.length > 1 ? g.points : [g.start, p])
          } else el = buildLine(g.spec, g.id, g.spec.path === 'curved' ? curvedPoints(g.start, p) : [g.start, p])
        } else {
          const min = { x: Math.min(g.start.x, p.x), y: Math.min(g.start.y, p.y) }
          const max = { x: Math.max(g.start.x, p.x), y: Math.max(g.start.y, p.y) }
          el = defaultZone(g.id, g.kind === 'ellipse' ? 'ellipse' : 'rect', [min, max])
        }
        s.preview(addElements(base, [el]))
        return
      }
      case 'tap':
        return
    }
  }

  function onPointerUp(e: ReactPointerEvent<SVGSVGElement>) {
    pointers.current.delete(e.pointerId)
    clearTimer()
    const g = gesture.current
    const s = store.getState()
    if (!g) return
    if (g.type === 'pinch') {
      if (pointers.current.size < 2) gesture.current = null
      return
    }
    gesture.current = null

    switch (g.type) {
      case 'move':
        if (g.moved) s.end()
        else if (g.collapseTo) s.select(g.collapseTo)
        return
      case 'marquee': {
        s.setDraft(null)
        if (!g.moved) {
          if (!g.additive) s.select([])
          return
        }
        const to = display({ x: e.clientX, y: e.clientY })
        const box = { minX: Math.min(g.start.x, to.x), minY: Math.min(g.start.y, to.y), maxX: Math.max(g.start.x, to.x), maxY: Math.max(g.start.y, to.y) }
        const hits = expandToGroups(s.doc, elementsInBox(s.doc.elements, box, frame))
        s.select(g.additive ? [...new Set([...s.selection, ...hits])] : hits)
        return
      }
      case 'rotate':
      case 'resize':
      case 'point':
        s.end()
        return
      case 'draw': {
        if (!g.id) return
        if (g.spec?.path === 'freehand') {
          const el = s.doc.elements.find((x) => x.id === g.id)
          if (el?.kind === 'line') s.preview(updateElements(s.doc, [el.id], () => ({ ...el, points: simplifyPath(el.points, 0.12) })))
        }
        s.end()
        s.select([g.id])
        s.setTool('select')
        return
      }
      case 'tap': {
        if (distance({ x: e.clientX, y: e.clientY }, g.client) > TAP_SLOP_PX * 2) return
        if (s.tool === 'place' && s.armedSymbol) {
          const el = createSymbolElement(s.armedSymbol, g.at)
          s.commit(addElements(s.doc, [el]), [el.id])
        } else if (s.tool === 'text') {
          const id = newId()
          s.commit(addElements(s.doc, [{ id, kind: 'text', x: g.at.x, y: g.at.y, rotation: 0, text: 'Tekst', fontSize: 2.2, color: '#FFFFFF' }]), [id])
          s.setTool('select')
          s.setEditingText(id)
        } else if (s.tool === 'step') {
          const id = newId()
          s.commit(addElements(s.doc, [{ id, kind: 'step', x: g.at.x, y: g.at.y, value: nextStepValue(s.doc), color: '#FFFFFF' }]), [id])
        }
        return
      }
      case 'pan':
        return
    }
  }

  function onPointerCancel(e: ReactPointerEvent<SVGSVGElement>) {
    pointers.current.delete(e.pointerId)
    clearTimer()
    if (gesture.current && gesture.current.type !== 'pinch') store.getState().cancel()
    gesture.current = null
  }

  function onDoubleClick() {
    const s = store.getState()
    if (s.tool === 'polygon') finishPolygon(store)
    else if (s.selection.length === 1) {
      const el = s.doc.elements.find((x) => x.id === s.selection[0])
      if (el?.kind === 'text') s.setEditingText(el.id)
    }
  }

  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onDoubleClick }
}
