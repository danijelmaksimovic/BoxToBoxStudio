import { boxOfPoints, boxesIntersect, elementFrame, rotatePoint, type Box, type PitchFrame } from '@/domain/board/geometry'
import type { BoardElement, Point } from '@/domain/board/types'
import type { View } from './store'

/**
 * An element's frame in display coordinates (what the user sees). Symbols, text and steps stay upright
 * on vertical boards, so only zones swap their width and height there.
 */
export function displayFrame(el: BoardElement, frame: PitchFrame) {
  if (el.kind === 'line' || (el.kind === 'zone' && el.shape === 'polygon')) {
    const b = boxOfPoints(el.points.map(frame.toDisplay))
    return { center: { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 }, halfWidth: (b.maxX - b.minX) / 2, halfHeight: (b.maxY - b.minY) / 2, rotation: 0 }
  }
  const f = elementFrame(el)
  const swap = el.kind === 'zone' && frame.vertical
  return {
    center: frame.toDisplay(f.center),
    halfWidth: swap ? f.halfHeight : f.halfWidth,
    halfHeight: swap ? f.halfWidth : f.halfHeight,
    rotation: f.rotation,
  }
}

export function displayBox(el: BoardElement, frame: PitchFrame): Box {
  const { center: c, halfWidth: hw, halfHeight: hh, rotation } = displayFrame(el, frame)
  const corners = [
    { x: c.x - hw, y: c.y - hh },
    { x: c.x + hw, y: c.y - hh },
    { x: c.x + hw, y: c.y + hh },
    { x: c.x - hw, y: c.y + hh },
  ]
  return boxOfPoints(rotation ? corners.map((p) => rotatePoint(p, c, rotation)) : corners)
}

export function elementsInBox(elements: BoardElement[], box: Box, frame: PitchFrame): string[] {
  return elements.filter((el) => !el.locked && boxesIntersect(displayBox(el, frame), box)).map((el) => el.id)
}

/** Screen pixels → display units for an SVG with preserveAspectRatio="xMidYMid meet". */
export function clientToDisplay(client: Point, view: View, rect: DOMRect | { left: number; top: number; width: number; height: number }): Point {
  const k = Math.min(rect.width / view.w, rect.height / view.h) || 1
  const ox = (rect.width - view.w * k) / 2
  const oy = (rect.height - view.h * k) / 2
  return { x: view.x + (client.x - rect.left - ox) / k, y: view.y + (client.y - rect.top - oy) / k }
}

export const unitsPerPixel = (view: View, rect: { width: number; height: number }) =>
  1 / (Math.min(rect.width / view.w, rect.height / view.h) || 1)

/** New view, zoomed by `factor` so that the display point under `client` stays put. */
export function zoomView(view: View, factor: number, client: Point, rect: DOMRect | { left: number; top: number; width: number; height: number }, limits: { min: number; max: number }): View {
  const anchor = clientToDisplay(client, view, rect)
  const w = Math.min(limits.max, Math.max(limits.min, view.w / factor))
  const h = (view.h * w) / view.w
  const next = { x: 0, y: 0, w, h }
  const k = Math.min(rect.width / w, rect.height / h) || 1
  const ox = (rect.width - w * k) / 2
  const oy = (rect.height - h * k) / 2
  next.x = anchor.x - (client.x - rect.left - ox) / k
  next.y = anchor.y - (client.y - rect.top - oy) / k
  return next
}
