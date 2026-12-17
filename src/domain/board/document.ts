import type { LegendDetail, LegendSymbol, SymbolAppearance } from '@/domain/legend/types'
import { moveElement } from './geometry'
import {
  BOARD_SCHEMA_VERSION,
  MAX_ELEMENTS,
  PITCH_SIZES,
  type BoardDocument,
  type BoardElement,
  type Pitch,
  type PitchType,
  type Point,
  type SymbolElement,
} from './types'

export const newId = () => crypto.randomUUID()

/** Portrait screens (phones) start with a vertical pitch, which uses the screen better. */
export const preferredOrientation = (): Pitch['orientation'] =>
  typeof window !== 'undefined' && window.innerHeight > window.innerWidth ? 'vertical' : 'horizontal'

export function createBoardDocument(type: PitchType = 'full', orientation: Pitch['orientation'] = 'horizontal'): BoardDocument {
  return {
    schemaVersion: BOARD_SCHEMA_VERSION,
    pitch: { type, ...PITCH_SIZES[type], orientation, surface: 'grass' },
    elements: [],
    animations: [],
  }
}

/** Changes the pitch; elements keep their metre coordinates. */
export function setPitch(doc: BoardDocument, patch: Partial<Pitch>): BoardDocument {
  const pitch = { ...doc.pitch, ...patch }
  if (patch.type && patch.type !== 'blank' && patch.lengthM === undefined) Object.assign(pitch, PITCH_SIZES[patch.type])
  return { ...doc, pitch }
}

export function addElements(doc: BoardDocument, elements: BoardElement[]): BoardDocument {
  if (doc.elements.length + elements.length > MAX_ELEMENTS) return doc
  return { ...doc, elements: [...doc.elements, ...elements] }
}

export function updateElements(doc: BoardDocument, ids: Iterable<string>, update: (el: BoardElement) => BoardElement): BoardDocument {
  const set = new Set(ids)
  return { ...doc, elements: doc.elements.map((el) => (set.has(el.id) ? update(el) : el)) }
}

export function removeElements(doc: BoardDocument, ids: Iterable<string>): BoardDocument {
  const set = new Set(ids)
  return { ...doc, elements: doc.elements.filter((el) => !set.has(el.id)) }
}

/** Selecting one member of a group selects the whole group. */
export function expandToGroups(doc: BoardDocument, ids: Iterable<string>): string[] {
  const set = new Set(ids)
  const groups = new Set(doc.elements.filter((el) => set.has(el.id) && el.groupId).map((el) => el.groupId))
  return doc.elements.filter((el) => set.has(el.id) || (el.groupId && groups.has(el.groupId))).map((el) => el.id)
}

/** Copies elements (with new ids and new group ids) on top, shifted by `offset` metres. */
export function duplicateElements(doc: BoardDocument, ids: Iterable<string>, offset = 2): { doc: BoardDocument; ids: string[] } {
  const set = new Set(ids)
  const groupMap = new Map<string, string>()
  const copies = doc.elements
    .filter((el) => set.has(el.id))
    .map((el) => {
      const groupId = el.groupId ? (groupMap.get(el.groupId) ?? groupMap.set(el.groupId, newId()).get(el.groupId)) : undefined
      return moveElement({ ...el, id: newId(), groupId, locked: undefined }, offset, offset)
    })
  if (copies.length === 0 || doc.elements.length + copies.length > MAX_ELEMENTS) return { doc, ids: [] }
  return { doc: addElements(doc, copies), ids: copies.map((c) => c.id) }
}

export type ReorderDirection = 'forward' | 'backward' | 'front' | 'back'

export function reorderElements(doc: BoardDocument, ids: Iterable<string>, direction: ReorderDirection): BoardDocument {
  const set = new Set(ids)
  const selected = doc.elements.filter((el) => set.has(el.id))
  const rest = doc.elements.filter((el) => !set.has(el.id))
  if (direction === 'front') return { ...doc, elements: [...rest, ...selected] }
  if (direction === 'back') return { ...doc, elements: [...selected, ...rest] }
  const elements = [...doc.elements]
  const step = direction === 'forward' ? 1 : -1
  const order = direction === 'forward' ? [...elements.keys()].reverse() : [...elements.keys()]
  for (const i of order) {
    const j = i + step
    const a = elements[i]!
    const b = elements[j]
    if (set.has(a.id) && b && !set.has(b.id)) {
      elements[i] = b
      elements[j] = a
    }
  }
  return { ...doc, elements }
}

export function groupElements(doc: BoardDocument, ids: string[]): BoardDocument {
  if (ids.length < 2) return doc
  const groupId = newId()
  return updateElements(doc, ids, (el) => ({ ...el, groupId }))
}

export function ungroupElements(doc: BoardDocument, ids: Iterable<string>): BoardDocument {
  return updateElements(doc, ids, ({ groupId: _groupId, ...el }) => el as BoardElement)
}

export function nextStepValue(doc: BoardDocument): number {
  return Math.max(0, ...doc.elements.map((el) => (el.kind === 'step' ? el.value : 0))) + 1
}

export function appearanceOf(symbol: LegendSymbol): SymbolAppearance {
  const { name, shape, fillColor, strokeColor, lineStyle, strokeWidth, label, number, size, svgMarkup } = symbol
  return { name, shape, fillColor, strokeColor, lineStyle, strokeWidth, label, number, size, svgMarkup }
}

export function createSymbolElement(symbol: LegendSymbol, at: Point): SymbolElement {
  return {
    id: newId(),
    kind: 'symbol',
    symbolRef: { legendId: symbol.legendId, symbolId: symbol.id },
    appearance: appearanceOf(symbol),
    x: at.x,
    y: at.y,
    rotation: 0,
    scale: 1,
  }
}

const sameAppearance = (a: SymbolAppearance, b: SymbolAppearance) =>
  (Object.keys(a) as (keyof SymbolAppearance)[]).every((key) => a[key] === b[key])

/** Symbol elements whose snapshot differs from the current symbol in `legend`. */
export function outdatedElementIds(doc: BoardDocument, legend: Pick<LegendDetail, 'symbols'>): string[] {
  const symbols = new Map(legend.symbols.map((s) => [s.id, s]))
  return doc.elements
    .filter((el): el is SymbolElement => el.kind === 'symbol')
    .filter((el) => {
      const symbol = symbols.get(el.symbolRef.symbolId)
      return symbol !== undefined && !sameAppearance(el.appearance, appearanceOf(symbol))
    })
    .map((el) => el.id)
}

/** "Ažuriraj prema legendi": re-copies the appearance of symbols that still exist. Per-element label/number stay. */
export function refreshFromLegend(doc: BoardDocument, legend: Pick<LegendDetail, 'symbols'>): BoardDocument {
  const symbols = new Map(legend.symbols.map((s) => [s.id, s]))
  const ids = outdatedElementIds(doc, legend)
  return updateElements(doc, ids, (el) => {
    const symbol = el.kind === 'symbol' ? symbols.get(el.symbolRef.symbolId) : undefined
    return symbol && el.kind === 'symbol' ? { ...el, appearance: appearanceOf(symbol) } : el
  })
}

/** Ids of legend symbols used on the board (the database derives the same list for "where used"). */
export function usedSymbolIds(doc: BoardDocument): string[] {
  const ids = doc.elements.flatMap((el) => (el.kind === 'symbol' ? [el.symbolRef.symbolId] : el.kind === 'line' && el.symbolRef ? [el.symbolRef.symbolId] : []))
  return [...new Set(ids)]
}
