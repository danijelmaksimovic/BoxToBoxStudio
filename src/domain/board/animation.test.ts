import { describe, expect, it } from 'vitest'
import { defaultLegendPayload } from '@/domain/legend/defaultLegend'
import { payloadToDetail } from '@/domain/legend/local'
import {
  addAnimation,
  createTimeline,
  duplicateStep,
  insertStep,
  moveStep,
  removeStep,
  setBallCarrier,
  setStepPoses,
  stepAt,
} from './animation'
import { addElements, createBoardDocument, createSymbolElement, updateElements } from './document'
import { migrateBoardDocument } from './schemas'
import type { BoardDocument, LineElement, SymbolElement } from './types'

const legend = payloadToDetail(defaultLegendPayload(), 'legend-1')
const playerSymbol = legend.symbols.find((s) => s.name === 'Igrač')!
const ballSymbol = legend.symbols.find((s) => s.name === 'Lopta')!

function setup() {
  const a = { ...createSymbolElement(playerSymbol, { x: 10, y: 10 }), id: 'a' }
  const b = { ...createSymbolElement(playerSymbol, { x: 30, y: 10 }), id: 'b' }
  const ball = { ...createSymbolElement(ballSymbol, { x: 11, y: 11 }), id: 'ball' }
  const run: LineElement = {
    id: 'run', kind: 'line', path: 'straight', points: [{ x: 10, y: 10 }, { x: 10, y: 30 }], semantic: 'run',
    lineStyle: 'dashed', color: '#FFFFFF', width: 3, arrowStart: false, arrowEnd: true,
  }
  const base = addElements(createBoardDocument('half'), [a, b, ball, run])
  const { doc, id } = addAnimation(base, 'Napad')
  return { doc, id }
}

/** Moves element `elId` to (x, y) in step k, the way the editor does it. */
function move(doc: BoardDocument, id: string, k: number, elId: string, x: number, y: number) {
  const timeline = createTimeline(doc, doc.animations.find((a) => a.id === id)!)
  const edited = updateElements(timeline.stepDocument(k), [elId], (el) => ({ ...el, x, y }) as SymbolElement)
  return setStepPoses(doc, id, k, edited, timeline.states)
}

const at = (doc: BoardDocument, elId: string) => doc.elements.find((e) => e.id === elId) as SymbolElement | LineElement | undefined

describe('board animation', () => {
  it('stores only moved elements and interpolates between steps', () => {
    const { id, doc: initial } = setup()
    let doc = initial
    doc = move(doc, id, 1, 'b', 30, 40)
    expect(doc.animations[0]!.steps[0]!.transforms).toEqual({ b: { x: 30, y: 40, rotation: 0 } })
    // moving back to the previous position removes the entry
    expect(move(doc, id, 1, 'b', 30, 10).animations[0]!.steps[0]!.transforms).toEqual({})

    const timeline = createTimeline(doc, doc.animations[0]!)
    expect(timeline.duration).toBe(1500)
    expect((at(timeline.frameAt(0), 'b') as SymbolElement).y).toBe(10)
    expect((at(timeline.frameAt(750), 'b') as SymbolElement).y).toBeCloseTo(25)
    expect((at(timeline.frameAt(1500), 'b') as SymbolElement).y).toBe(40)
    // untouched elements keep their identity, every element is read-only during playback
    expect(timeline.frameAt(750).elements.every((e) => e.locked)).toBe(true)
  })

  it('later steps start where earlier ones ended', () => {
    const { id, doc: initial } = setup()
    let doc = initial
    doc = move(doc, id, 1, 'b', 30, 40)
    doc = insertStep(doc, id, 1)
    doc = move(doc, id, 2, 'a', 20, 10)
    const t = createTimeline(doc, doc.animations[0]!)
    expect(stepAt(doc.animations[0]!, 2000)).toEqual({ step: 2, progress: 1 / 3 })
    const end = t.stepDocument(2)
    expect(at(end, 'b')).toMatchObject({ x: 30, y: 40 })
    expect(at(end, 'a')).toMatchObject({ x: 20, y: 10 })
    // step 0 is the board itself and cannot be moved
    expect(t.stepDocument(0).elements.every((e) => e.locked)).toBe(true)
    expect(t.stepDocument(2).elements.find((e) => e.id === 'a')?.locked).toBeUndefined()
  })

  it('a run arrow follows its player and disappears at the end of the run', () => {
    const { id, doc: initial } = setup()
    let doc = initial
    doc = move(doc, id, 1, 'a', 10, 20)
    let t = createTimeline(doc, doc.animations[0]!)
    expect((at(t.stepDocument(1), 'run') as LineElement).points[0]).toEqual({ x: 10, y: 20 })
    doc = move(doc, id, 1, 'a', 10, 30)
    t = createTimeline(doc, doc.animations[0]!)
    expect(at(t.stepDocument(1), 'run')).toBeUndefined()
  })

  it('the ball follows its carrier and can be passed', () => {
    const { id, doc: initial } = setup()
    let doc = initial
    let t = createTimeline(doc, doc.animations[0]!)
    doc = setBallCarrier(doc, id, 1, 'ball', 'a', t.states)
    doc = move(doc, id, 1, 'a', 10, 30)
    t = createTimeline(doc, doc.animations[0]!)
    const ball1 = at(t.stepDocument(1), 'ball') as SymbolElement
    expect(Math.hypot(ball1.x - 10, ball1.y - 30)).toBeLessThan(2)
    // a carried ball cannot be dragged on its own
    expect(t.stepDocument(1).elements.find((e) => e.id === 'ball')?.locked).toBe(true)

    doc = insertStep(doc, id, 1)
    t = createTimeline(doc, doc.animations[0]!)
    doc = setBallCarrier(doc, id, 2, 'ball', 'b', t.states)
    t = createTimeline(doc, doc.animations[0]!)
    const ball2 = at(t.stepDocument(2), 'ball') as SymbolElement
    expect(Math.hypot(ball2.x - 30, ball2.y - 10)).toBeLessThan(2)
    // halfway through the pass the ball is between the players
    const mid = at(t.frameAt(1500 + 750), 'ball') as SymbolElement
    expect(mid.x).toBeGreaterThan(12)
    expect(mid.x).toBeLessThan(29)
    // the same carrier as before is not stored again
    expect(setBallCarrier(doc, id, 2, 'ball', 'a', t.states).animations[0]!.steps[1]!.ballCarrier).toBeUndefined()
  })

  it('duplicates, moves and removes steps; documents round-trip through the schema', () => {
    const { id, doc: initial } = setup()
    let doc = initial
    doc = move(doc, id, 1, 'b', 30, 40)
    doc = duplicateStep(doc, id, 1)
    doc = move(doc, id, 2, 'b', 40, 40)
    const [s1, s2] = doc.animations[0]!.steps
    expect(moveStep(doc, id, 2, -1).animations[0]!.steps.map((s) => s.id)).toEqual([s2!.id, s1!.id])
    expect(removeStep(doc, id, 1).animations[0]!.steps.map((s) => s.id)).toEqual([s2!.id])
    expect(migrateBoardDocument(JSON.parse(JSON.stringify(doc)))).toEqual(doc)
    const broken = JSON.parse(JSON.stringify(doc))
    broken.animations[0].steps[0].durationMs = 0
    expect(migrateBoardDocument(broken)).toBeNull()
  })
})
