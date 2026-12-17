import { describe, expect, it } from 'vitest'
import { defaultLegendPayload } from '@/domain/legend/defaultLegend'
import { payloadToDetail } from '@/domain/legend/local'
import {
  addElements,
  createBoardDocument,
  createSymbolElement,
  duplicateElements,
  expandToGroups,
  groupElements,
  nextStepValue,
  outdatedElementIds,
  refreshFromLegend,
  reorderElements,
  setPitch,
  ungroupElements,
  usedSymbolIds,
} from './document'
import { elementBox, pitchFrame, rotatePoint, simplifyPath } from './geometry'
import { migrateBoardDocument } from './schemas'
import type { BoardDocument, StepElement } from './types'

const legend = payloadToDetail(defaultLegendPayload(), 'legend-1')
const player = legend.symbols[0]!

const step = (id: string, value = 1): StepElement => ({ id, kind: 'step', x: 0, y: 0, value, color: '#FFFFFF' })
const ids = (doc: BoardDocument) => doc.elements.map((e) => e.id)

describe('board document', () => {
  it('creates a valid empty document and round-trips through the schema', () => {
    const doc = addElements(createBoardDocument('half'), [createSymbolElement(player, { x: 10, y: 20 })])
    expect(doc.pitch).toMatchObject({ type: 'half', lengthM: 52.5, widthM: 68, orientation: 'horizontal' })
    expect(migrateBoardDocument(JSON.parse(JSON.stringify(doc)))).toEqual(doc)
  })

  it('upgrades documents without animations and rejects garbage', () => {
    const { animations: _a, ...old } = createBoardDocument()
    expect(migrateBoardDocument(old)?.animations).toEqual([])
    expect(migrateBoardDocument({ schemaVersion: 1 })).toBeNull()
    expect(migrateBoardDocument('x')).toBeNull()
  })

  it('switching the pitch keeps element coordinates', () => {
    const doc = addElements(createBoardDocument(), [createSymbolElement(player, { x: 30, y: 20 })])
    const next = setPitch(doc, { type: 'third' })
    expect(next.pitch).toMatchObject({ lengthM: 35, widthM: 68 })
    expect(next.elements[0]).toMatchObject({ x: 30, y: 20 })
    expect(setPitch(doc, { type: 'blank', lengthM: 20, widthM: 15 }).pitch).toMatchObject({ lengthM: 20, widthM: 15 })
  })

  it('reorders z-order', () => {
    const doc = addElements(createBoardDocument(), [step('a'), step('b'), step('c'), step('d')])
    expect(ids(reorderElements(doc, ['a'], 'front'))).toEqual(['b', 'c', 'd', 'a'])
    expect(ids(reorderElements(doc, ['c', 'd'], 'back'))).toEqual(['c', 'd', 'a', 'b'])
    expect(ids(reorderElements(doc, ['a', 'b'], 'forward'))).toEqual(['c', 'a', 'b', 'd'])
    expect(ids(reorderElements(doc, ['d'], 'backward'))).toEqual(['a', 'b', 'd', 'c'])
    expect(ids(reorderElements(doc, ['a'], 'backward'))).toEqual(['a', 'b', 'c', 'd'])
  })

  it('groups, expands selection to groups and duplicates with new group ids', () => {
    let doc = addElements(createBoardDocument(), [step('a'), step('b'), step('c')])
    doc = groupElements(doc, ['a', 'b'])
    expect(expandToGroups(doc, ['a'])).toEqual(['a', 'b'])
    const { doc: dup, ids: copies } = duplicateElements(doc, ['a', 'b'])
    expect(copies).toHaveLength(2)
    const [c1, c2] = dup.elements.slice(3)
    expect(c1!.groupId).toBe(c2!.groupId)
    expect(c1!.groupId).not.toBe(doc.elements[0]!.groupId)
    expect(c1).toMatchObject({ x: 2, y: 2 })
    expect(ungroupElements(doc, ['a', 'b']).elements.every((e) => !e.groupId)).toBe(true)
  })

  it('numbers steps and lists used symbols', () => {
    const doc = addElements(createBoardDocument(), [step('a', 3), createSymbolElement(player, { x: 1, y: 1 }), createSymbolElement(player, { x: 2, y: 1 })])
    expect(nextStepValue(doc)).toBe(4)
    expect(usedSymbolIds(doc)).toEqual([player.id])
  })

  it('refreshes appearance from the legend but keeps per-element number', () => {
    const el = { ...createSymbolElement(player, { x: 1, y: 1 }), number: 9 }
    const doc = addElements(createBoardDocument(), [el])
    const changed = { ...legend, symbols: legend.symbols.map((s) => (s.id === player.id ? { ...s, fillColor: '#000000' } : s)) }
    expect(outdatedElementIds(doc, legend)).toEqual([])
    expect(outdatedElementIds(doc, changed)).toEqual([el.id])
    const refreshed = refreshFromLegend(doc, changed).elements[0]
    expect(refreshed).toMatchObject({ number: 9, appearance: { fillColor: '#000000' } })
    // symbols deleted from the legend keep their snapshot
    expect(refreshFromLegend(doc, { symbols: [] })).toEqual(doc)
  })
})

describe('geometry', () => {
  it('maps vertical boards by turning the pitch 90° clockwise', () => {
    const frame = pitchFrame({ lengthM: 105, widthM: 68, orientation: 'vertical' })
    expect(frame).toMatchObject({ width: 68, height: 105 })
    const p = { x: 10, y: 5 }
    expect(frame.toDisplay(p)).toEqual({ x: 63, y: 10 })
    expect(frame.toPitch(frame.toDisplay(p))).toEqual(p)
  })

  it('computes rotated bounding boxes', () => {
    const el = { ...createSymbolElement(player, { x: 10, y: 10 }), scale: 2 }
    const size = player.size * 2
    expect(elementBox(el)).toEqual({ minX: 10 - size / 2, minY: 10 - size / 2, maxX: 10 + size / 2, maxY: 10 + size / 2 })
    const r = rotatePoint({ x: 1, y: 0 }, { x: 0, y: 0 }, 90)
    expect(r.x).toBeCloseTo(0)
    expect(r.y).toBeCloseTo(1)
  })

  it('simplifies freehand paths', () => {
    const line = Array.from({ length: 20 }, (_, i) => ({ x: i, y: 0.01 * (i % 2) }))
    expect(simplifyPath(line)).toHaveLength(2)
  })
})
