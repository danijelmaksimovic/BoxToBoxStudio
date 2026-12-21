import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { pitchFrame } from '@/domain/board/geometry'
import type { BoardDocument } from '@/domain/board/types'
import { StaticBoard, type BoardBackground } from './boardSvg'

/**
 * The SVG markup of a board with plain ids (React ids contain characters some SVG consumers reject)
 * and the font family renamed to `fontFamily`.
 */
export function boardMarkup(document: BoardDocument, background: BoardBackground, fontFamily = 'Inter Variable') {
  const container = window.document.createElement('div')
  const root = createRoot(container)
  flushSync(() => root.render(<StaticBoard document={document} background={background} />))
  let markup = container.innerHTML
  root.unmount()
  const ids = [...new Set([...markup.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]!))]
  ids.forEach((id, i) => {
    markup = markup.split(`id="${id}"`).join(`id="b${i}"`).split(`#${id}`).join(`#b${i}`)
  })
  if (fontFamily !== 'Inter Variable') markup = markup.split('Inter Variable').join(fontFamily)
  const frame = pitchFrame(document.pitch)
  const m = background === 'pitch' ? 3 : 1
  return { markup, width: frame.width + m * 2, height: frame.height + m * 2 }
}
