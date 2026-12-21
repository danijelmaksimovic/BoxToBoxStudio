import { useSyncExternalStore, type ReactNode } from 'react'

let content: ReactNode = null
const listeners = new Set<() => void>()

/** Prints `node` on its own (light, A4, without the app around it); null clears it. */
export function printNode(node: ReactNode) {
  content = node
  listeners.forEach((l) => l())
}

export function usePrintContent(): ReactNode {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => content,
  )
}
