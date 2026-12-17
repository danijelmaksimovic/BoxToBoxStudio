import { STEP_SIZE, type BoardElement, type Pitch, type Point, type TextElement } from './types'

export type Box = { minX: number; minY: number; maxX: number; maxY: number }

export const toRad = (deg: number) => (deg * Math.PI) / 180
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export const round = (value: number, digits = 2) => Math.round(value * 10 ** digits) / 10 ** digits

export function rotatePoint(p: Point, center: Point, deg: number): Point {
  const r = toRad(deg)
  const dx = p.x - center.x
  const dy = p.y - center.y
  return { x: center.x + dx * Math.cos(r) - dy * Math.sin(r), y: center.y + dx * Math.sin(r) + dy * Math.cos(r) }
}

export function boxOfPoints(points: Point[]): Box {
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) }
}

export function unionBoxes(boxes: Box[]): Box | null {
  if (boxes.length === 0) return null
  return {
    minX: Math.min(...boxes.map((b) => b.minX)),
    minY: Math.min(...boxes.map((b) => b.minY)),
    maxX: Math.max(...boxes.map((b) => b.maxX)),
    maxY: Math.max(...boxes.map((b) => b.maxY)),
  }
}

export const boxCenter = (b: Box): Point => ({ x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 })
export const boxesIntersect = (a: Box, b: Box) => a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY

/** Approximate text block size in metres (Inter, bold). */
export function textSize(el: Pick<TextElement, 'text' | 'fontSize'>): { width: number; height: number } {
  const lines = (el.text || ' ').split('\n')
  const longest = Math.max(...lines.map((l) => l.length), 1)
  return { width: longest * el.fontSize * 0.58, height: lines.length * el.fontSize * 1.2 }
}

/**
 * Centre and half extents of an element in its own (unrotated) frame, in pitch metres.
 * Lines and polygons have no own frame: their box is axis-aligned.
 */
export function elementFrame(el: BoardElement): { center: Point; halfWidth: number; halfHeight: number; rotation: number } {
  switch (el.kind) {
    case 'symbol': {
      const r = (el.appearance.size * el.scale) / 2
      return { center: { x: el.x, y: el.y }, halfWidth: r, halfHeight: r, rotation: el.rotation }
    }
    case 'text': {
      const { width, height } = textSize(el)
      return { center: { x: el.x, y: el.y }, halfWidth: width / 2, halfHeight: height / 2, rotation: el.rotation }
    }
    case 'step':
      return { center: { x: el.x, y: el.y }, halfWidth: STEP_SIZE / 2, halfHeight: STEP_SIZE / 2, rotation: 0 }
    case 'zone':
    case 'line': {
      // rect/ellipse zones rotate around their centre; lines and polygons use their point box
      const b = boxOfPoints(el.points)
      const rotation = el.kind === 'zone' && el.shape !== 'polygon' ? el.rotation : 0
      return { center: boxCenter(b), halfWidth: (b.maxX - b.minX) / 2, halfHeight: (b.maxY - b.minY) / 2, rotation }
    }
  }
}

/** Axis-aligned bounding box in pitch metres. */
export function elementBox(el: BoardElement): Box {
  const { center, halfWidth: hw, halfHeight: hh, rotation } = elementFrame(el)
  const corners = [
    { x: center.x - hw, y: center.y - hh },
    { x: center.x + hw, y: center.y - hh },
    { x: center.x + hw, y: center.y + hh },
    { x: center.x - hw, y: center.y + hh },
  ]
  return boxOfPoints(rotation ? corners.map((c) => rotatePoint(c, center, rotation)) : corners)
}

const movePoints = (points: Point[], dx: number, dy: number) => points.map((p) => ({ x: round(p.x + dx, 3), y: round(p.y + dy, 3) }))

export function moveElement<T extends BoardElement>(el: T, dx: number, dy: number): T {
  if (el.kind === 'line' || el.kind === 'zone') return { ...el, points: movePoints(el.points, dx, dy) }
  return { ...el, x: round(el.x + dx, 3), y: round(el.y + dy, 3) }
}

/** Ramer–Douglas–Peucker simplification for freehand paths. */
export function simplifyPath(points: Point[], tolerance = 0.25): Point[] {
  if (points.length <= 2) return points
  const first = points[0]!
  const last = points[points.length - 1]!
  let maxDistance = 0
  let index = 0
  const length = distance(first, last) || 1e-9
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i]!
    const d = Math.abs((last.x - first.x) * (first.y - p.y) - (first.x - p.x) * (last.y - first.y)) / length
    if (d > maxDistance) {
      maxDistance = d
      index = i
    }
  }
  if (maxDistance <= tolerance) return [first, last]
  const left = simplifyPath(points.slice(0, index + 1), tolerance)
  const right = simplifyPath(points.slice(index), tolerance)
  return [...left.slice(0, -1), ...right]
}

/** Smooth SVG path through points (Catmull-Rom → cubic Bézier). */
export function smoothPath(points: Point[]): string {
  if (points.length < 3) return points.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join(' ')
  let d = `M${points[0]!.x} ${points[0]!.y}`
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i]!
    const p1 = points[i]!
    const p2 = points[i + 1]!
    const p3 = points[i + 2] ?? p2
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 }
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 }
    d += ` C${round(c1.x, 3)} ${round(c1.y, 3)} ${round(c2.x, 3)} ${round(c2.y, 3)} ${p2.x} ${p2.y}`
  }
  return d
}

/**
 * Pitch ↔ display coordinates. Vertical boards are the same pitch turned 90° clockwise, so element
 * coordinates never change when the orientation is switched.
 */
export function pitchFrame(pitch: Pick<Pitch, 'lengthM' | 'widthM' | 'orientation'>) {
  const vertical = pitch.orientation === 'vertical'
  const W = pitch.widthM
  return {
    vertical,
    width: vertical ? pitch.widthM : pitch.lengthM,
    height: vertical ? pitch.lengthM : pitch.widthM,
    toDisplay: (p: Point): Point => (vertical ? { x: W - p.y, y: p.x } : p),
    toPitch: (d: Point): Point => (vertical ? { x: d.y, y: W - d.x } : d),
  }
}
export type PitchFrame = ReturnType<typeof pitchFrame>
