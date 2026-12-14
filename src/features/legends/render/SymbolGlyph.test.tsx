import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { SYMBOL_SHAPES, type SymbolAppearance } from '@/domain/legend/types'
import { SymbolPreview } from './SymbolPreview'

const base: SymbolAppearance = {
  name: 'Test',
  shape: 'circle',
  fillColor: '#2563EB',
  strokeColor: '#FFFFFF',
  lineStyle: null,
  strokeWidth: 1.5,
  label: 'A',
  number: null,
  size: 2,
  svgMarkup: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1"/></svg>',
}

describe('SymbolPreview', () => {
  it.each(SYMBOL_SHAPES)('renders the %s shape', (shape) => {
    const { container } = render(<SymbolPreview appearance={{ ...base, shape }} />)
    expect(container.querySelector(`[data-shape="${shape}"]`)).not.toBeNull()
  })

  it('shows the number before the label and uses the line style', () => {
    const { container, rerender } = render(<SymbolPreview appearance={{ ...base, number: 7 }} />)
    expect(container.querySelector('text')?.textContent).toBe('7')
    rerender(<SymbolPreview appearance={{ ...base, shape: 'arrow', lineStyle: 'dashed', label: null }} />)
    expect(container.querySelector('line')?.getAttribute('stroke-dasharray')).toBeTruthy()
  })

  it('renders custom SVG as an image (never inline markup)', () => {
    const { container } = render(<SymbolPreview appearance={{ ...base, shape: 'custom_svg' }} />)
    expect(container.querySelector('image')?.getAttribute('href')).toMatch(/^data:image\/svg\+xml/)
  })
})
