import { describe, expect, it } from 'vitest'
import { sanitizeSvg } from './sanitizeSvg'

describe('sanitizeSvg', () => {
  it('keeps safe shapes and adds xmlns', () => {
    const result = sanitizeSvg('<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="red"/></svg>')
    expect(result).toContain('<circle')
    expect(result).toContain('xmlns="http://www.w3.org/2000/svg"')
  })
  it('removes scripts, handlers and external references', () => {
    const result = sanitizeSvg(
      '<svg onload="alert(1)"><script>alert(2)</script><a href="javascript:x"><rect width="5" height="5"/></a><image href="https://evil.test/x.png"/></svg>',
    )
    expect(result).not.toMatch(/onload|script|javascript|evil/i)
  })
  it('rejects non-SVG input', () => {
    expect(sanitizeSvg('<div>hello</div>')).toBeNull()
    expect(sanitizeSvg('')).toBeNull()
  })
})
