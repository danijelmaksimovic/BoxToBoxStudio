import {
  duplicateElements,
  expandToGroups,
  groupElements,
  removeElements,
  reorderElements,
  ungroupElements,
  updateElements,
  type ReorderDirection,
} from '@/domain/board/document'
import type { EditorStore } from './store'

/** Actions on the current selection; shared by keyboard shortcuts, the panel and the mobile action bar. */
export function selectionActions(store: EditorStore) {
  const get = () => store.getState()
  const selected = () => get().doc.elements.filter((el) => get().selection.includes(el.id))
  return {
    duplicate() {
      const { doc, ids } = duplicateElements(get().doc, get().selection)
      if (ids.length) get().commit(doc, ids)
    },
    remove() {
      const ids = selected().filter((el) => !el.locked).map((el) => el.id)
      if (ids.length) get().commit(removeElements(get().doc, ids), [])
    },
    toggleLock() {
      const lock = selected().some((el) => !el.locked)
      get().commit(updateElements(get().doc, get().selection, (el) => ({ ...el, locked: lock || undefined })))
    },
    group() {
      get().commit(groupElements(get().doc, get().selection))
    },
    ungroup() {
      get().commit(ungroupElements(get().doc, get().selection))
    },
    reorder(direction: ReorderDirection) {
      get().commit(reorderElements(get().doc, get().selection, direction))
    },
    nudge(dx: number, dy: number) {
      const ids = selected().filter((el) => !el.locked).map((el) => el.id)
      if (!ids.length) return
      get().commit(
        updateElements(get().doc, ids, (el) =>
          el.kind === 'line' || el.kind === 'zone'
            ? { ...el, points: el.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) }
            : { ...el, x: el.x + dx, y: el.y + dy },
        ),
      )
    },
    selectAll() {
      get().select(expandToGroups(get().doc, get().doc.elements.filter((el) => !el.locked).map((el) => el.id)))
    },
  }
}
