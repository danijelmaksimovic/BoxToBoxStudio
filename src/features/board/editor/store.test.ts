import { describe, expect, it } from 'vitest'
import { addElements, createBoardDocument, updateElements } from '@/domain/board/document'
import type { StepElement } from '@/domain/board/types'
import { createEditorStore, fitView } from './store'

const step = (id: string): StepElement => ({ id, kind: 'step', x: 1, y: 1, value: 1, color: '#FFFFFF' })

describe('editor store', () => {
  it('undo/redo of committed changes', () => {
    const store = createEditorStore(createBoardDocument())
    const s = () => store.getState()
    s().commit(addElements(s().doc, [step('a')]), ['a'])
    s().commit(addElements(s().doc, [step('b')]))
    expect(s().doc.elements).toHaveLength(2)
    expect(s().selection).toEqual(['a'])
    s().undo()
    expect(s().doc.elements.map((e) => e.id)).toEqual(['a'])
    s().redo()
    expect(s().doc.elements).toHaveLength(2)
    s().undo()
    s().commit(addElements(s().doc, [step('c')]))
    expect(s().future).toEqual([])
  })

  it('a continuous change (drag) is one undo step; cancel restores', () => {
    const store = createEditorStore(addElements(createBoardDocument(), [step('a')]))
    const s = () => store.getState()
    s().begin()
    for (let i = 1; i <= 5; i++) s().preview(updateElements(s().base!, ['a'], (el) => ({ ...el, x: i }) as StepElement))
    s().end()
    expect(s().past).toHaveLength(1)
    expect(s().doc.elements[0]).toMatchObject({ x: 5 })
    s().undo()
    expect(s().doc.elements[0]).toMatchObject({ x: 1 })

    s().begin()
    s().preview(updateElements(s().doc, ['a'], (el) => ({ ...el, x: 9 }) as StepElement))
    s().cancel()
    expect(s().doc.elements[0]).toMatchObject({ x: 1 })
    // a tap without movement creates no history entry
    s().begin()
    s().end()
    expect(s().past).toHaveLength(0)
  })

  it('fits the view to the pitch, also for vertical boards', () => {
    expect(fitView(createBoardDocument('half'))).toEqual({ x: -3, y: -3, w: 58.5, h: 74 })
    expect(fitView(createBoardDocument('full', 'vertical'))).toMatchObject({ w: 74, h: 111 })
  })
})
