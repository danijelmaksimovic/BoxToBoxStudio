import { pitchFrame } from '@/domain/board/geometry'
import type { BoardDocument, BoardElement } from '@/domain/board/types'
import { ElementView } from '@/features/board/editor/ElementView'
import { PitchView } from '@/features/board/editor/PitchView'

export type BoardBackground = 'pitch' | 'transparent'

const INK = '#0F172A'
const isWhite = (c: string) => /^#(fff|ffffff)$/i.test(c.trim()) || c.trim().toLowerCase() === 'white'

/** White lines and texts are drawn for grass; without it they would vanish on paper, so they turn dark. */
function forPaper(el: BoardElement): BoardElement {
  if ((el.kind === 'line' || el.kind === 'text') && isWhite(el.color)) return { ...el, color: INK }
  if (el.kind === 'zone' && isWhite(el.stroke)) return { ...el, stroke: INK }
  return el
}

/** A board as a stand-alone SVG (pitch metres → display units), for files and print. */
export function StaticBoard({ document, background = 'pitch', className }: { document: BoardDocument; background?: BoardBackground; className?: string }) {
  const frame = pitchFrame(document.pitch)
  const m = background === 'pitch' ? 3 : 1
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`${-m} ${-m} ${frame.width + m * 2} ${frame.height + m * 2}`}
      className={className}
      role="img"
    >
      <PitchView pitch={document.pitch} background={background === 'pitch'} />
      {document.elements.map((el) => (
        <ElementView key={el.id} el={background === 'pitch' ? el : forPaper(el)} frame={frame} />
      ))}
    </svg>
  )
}
