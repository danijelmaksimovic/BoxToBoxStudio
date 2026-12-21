import type { LineStyle, SymbolAppearance } from '@/domain/legend/types'

export const PITCH_TYPES = ['full', 'half', 'third', 'penalty', 'blank'] as const
export type PitchType = (typeof PITCH_TYPES)[number]

/** Standard sizes in metres (length × width). `blank` uses the user's size. */
export const PITCH_SIZES: Record<PitchType, { lengthM: number; widthM: number }> = {
  full: { lengthM: 105, widthM: 68 },
  half: { lengthM: 52.5, widthM: 68 },
  third: { lengthM: 35, widthM: 68 },
  penalty: { lengthM: 24, widthM: 44 },
  blank: { lengthM: 40, widthM: 30 },
}

export const ORIENTATIONS = ['horizontal', 'vertical'] as const
export type Orientation = (typeof ORIENTATIONS)[number]
export const SURFACES = ['grass', 'plain'] as const
export type Surface = (typeof SURFACES)[number]

export type Pitch = { type: PitchType; lengthM: number; widthM: number; orientation: Orientation; surface: Surface }

export type Point = { x: number; y: number }
export type SymbolRef = { legendId: string; symbolId: string }

type ElementBase = { id: string; locked?: boolean; groupId?: string }

/** A placed legend symbol. `appearance` is a snapshot; `label`/`number` are per-element overrides. */
export type SymbolElement = ElementBase & {
  kind: 'symbol'
  symbolRef: SymbolRef
  appearance: SymbolAppearance
  x: number
  y: number
  rotation: number
  scale: number
  label?: string | null
  number?: number | null
}

export const LINE_PATHS = ['straight', 'curved', 'freehand'] as const
export type LinePath = (typeof LINE_PATHS)[number]
export const LINE_SEMANTICS = ['pass', 'run', 'dribble', 'shot', 'generic'] as const
export type LineSemantic = (typeof LINE_SEMANTICS)[number]

/** straight: [start, end] · curved: [start, control, end] (quadratic) · freehand: polyline. */
export type LineElement = ElementBase & {
  kind: 'line'
  path: LinePath
  points: Point[]
  semantic: LineSemantic
  lineStyle: LineStyle
  color: string
  /** units of 0.1 m, like legend stroke width */
  width: number
  arrowStart: boolean
  arrowEnd: boolean
  symbolRef?: SymbolRef
}

export const ZONE_SHAPES = ['rect', 'ellipse', 'polygon'] as const
export type ZoneShape = (typeof ZONE_SHAPES)[number]

/** rect/ellipse: points = [min corner, max corner], rotated by `rotation` around the centre. polygon: vertices. */
export type ZoneElement = ElementBase & {
  kind: 'zone'
  shape: ZoneShape
  points: Point[]
  rotation: number
  fill: string
  fillOpacity: number
  stroke: string
  lineStyle: LineStyle
}

export type TextElement = ElementBase & {
  kind: 'text'
  x: number
  y: number
  rotation: number
  text: string
  /** metres */
  fontSize: number
  color: string
}

export type StepElement = ElementBase & { kind: 'step'; x: number; y: number; value: number; color: string }

export type BoardElement = SymbolElement | LineElement | ZoneElement | TextElement | StepElement
export type ElementKind = BoardElement['kind']

/** Target pose of an element at the end of a step (rotation omitted for step markers). */
export type StepTransform = { x: number; y: number; rotation?: number }

/** One step: only elements that move are listed; ballCarrier: ball id → player id (null = released). */
export type AnimationStep = {
  id: string
  durationMs: number
  transforms: Record<string, StepTransform>
  ballCarrier?: Record<string, string | null>
}

export type BoardAnimation = { id: string; name: string; steps: AnimationStep[] }

export const BOARD_SCHEMA_VERSION = 1

export type BoardDocument = {
  schemaVersion: typeof BOARD_SCHEMA_VERSION
  pitch: Pitch
  /** array order = z-order (last is on top) */
  elements: BoardElement[]
  animations: BoardAnimation[]
}

export const MAX_ELEMENTS = 500
export const STEP_SIZE = 1.8

export type BoardSummary = {
  id: string
  title: string
  legendId: string | null
  document: BoardDocument
  updatedAt: string
}
