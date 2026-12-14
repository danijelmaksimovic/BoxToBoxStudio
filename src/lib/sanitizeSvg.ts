import DOMPurify from 'dompurify'
import { MAX_SVG_LENGTH } from '@/domain/legend/schemas'

/**
 * Cleans user-provided SVG markup (no scripts, event handlers, external content).
 * Returns null when the input is not a usable SVG. Symbols are additionally rendered via
 * <image href="data:..."> so a browser never executes anything inside them.
 */
export function sanitizeSvg(markup: string): string | null {
  if (!markup.trim() || markup.length > MAX_SVG_LENGTH * 2) return null
  const clean = DOMPurify.sanitize(markup, {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: ['foreignObject', 'script', 'style', 'a', 'image', 'use'],
    FORBID_ATTR: ['href', 'xlink:href'],
  })
  const trimmed = clean.trim()
  if (!/^<svg[\s>]/i.test(trimmed) || trimmed.length > MAX_SVG_LENGTH) return null
  return trimmed.includes('xmlns=') ? trimmed : trimmed.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"')
}

export function svgDataUrl(markup: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`
}
