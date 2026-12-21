import { z } from 'zod'
import { HEX_COLOR, MAX_SVG_LENGTH } from '@/domain/legend/schemas'
import { LINE_STYLES, SYMBOL_SHAPES } from '@/domain/legend/types'
import {
  BOARD_SCHEMA_VERSION,
  LINE_PATHS,
  LINE_SEMANTICS,
  MAX_ELEMENTS,
  ORIENTATIONS,
  PITCH_TYPES,
  SURFACES,
  ZONE_SHAPES,
  type BoardDocument,
} from './types'

const color = z.string().regex(HEX_COLOR)
const coord = z.number().finite().min(-500).max(500)
const point = z.object({ x: coord, y: coord })
const id = z.string().min(1).max(64)
const base = { id, locked: z.boolean().optional(), groupId: id.optional() }

const appearanceSchema = z.object({
  name: z.string().max(60),
  shape: z.enum(SYMBOL_SHAPES),
  fillColor: color,
  strokeColor: color,
  lineStyle: z.enum(LINE_STYLES).nullable(),
  strokeWidth: z.number().min(0.5).max(10),
  label: z.string().max(4).nullable(),
  number: z.number().int().min(0).max(99).nullable(),
  size: z.number().min(0.3).max(12),
  svgMarkup: z.string().max(MAX_SVG_LENGTH).nullable(),
})

const symbolRef = z.object({ legendId: id, symbolId: id })

const elementSchema = z.discriminatedUnion('kind', [
  z.object({
    ...base,
    kind: z.literal('symbol'),
    symbolRef,
    appearance: appearanceSchema,
    x: coord,
    y: coord,
    rotation: z.number().finite(),
    scale: z.number().min(0.1).max(10),
    label: z.string().max(4).nullable().optional(),
    number: z.number().int().min(0).max(99).nullable().optional(),
  }),
  z.object({
    ...base,
    kind: z.literal('line'),
    path: z.enum(LINE_PATHS),
    points: z.array(point).min(2).max(500),
    semantic: z.enum(LINE_SEMANTICS),
    lineStyle: z.enum(LINE_STYLES),
    color,
    width: z.number().min(0.5).max(10),
    arrowStart: z.boolean(),
    arrowEnd: z.boolean(),
    symbolRef: symbolRef.optional(),
  }),
  z.object({
    ...base,
    kind: z.literal('zone'),
    shape: z.enum(ZONE_SHAPES),
    points: z.array(point).min(2).max(100),
    rotation: z.number().finite(),
    fill: color,
    fillOpacity: z.number().min(0).max(1),
    stroke: color,
    lineStyle: z.enum(LINE_STYLES),
  }),
  z.object({
    ...base,
    kind: z.literal('text'),
    x: coord,
    y: coord,
    rotation: z.number().finite(),
    text: z.string().max(500),
    fontSize: z.number().min(0.3).max(20),
    color,
  }),
  z.object({ ...base, kind: z.literal('step'), x: coord, y: coord, value: z.number().int().min(0).max(999), color }),
])

const stepSchema = z.object({
  id,
  durationMs: z.number().int().min(100).max(10000),
  transforms: z.record(id, z.object({ x: coord, y: coord, rotation: z.number().finite().optional() })),
  ballCarrier: z.record(id, id.nullable()).optional(),
})

export const boardDocumentSchema = z.object({
  schemaVersion: z.literal(BOARD_SCHEMA_VERSION),
  pitch: z.object({
    type: z.enum(PITCH_TYPES),
    lengthM: z.number().min(5).max(120),
    widthM: z.number().min(5).max(120),
    orientation: z.enum(ORIENTATIONS),
    surface: z.enum(SURFACES),
  }),
  elements: z.array(elementSchema).max(MAX_ELEMENTS),
  animations: z.array(z.object({ id, name: z.string().max(60), steps: z.array(stepSchema).max(50) })).max(10),
})

/**
 * Upgrades older documents to the current schemaVersion (never rejects a document only because it is old),
 * then validates it. Returns null when the data is not a board document.
 */
export function migrateBoardDocument(raw: unknown): BoardDocument | null {
  const value = typeof raw === 'object' && raw !== null ? { animations: [], ...raw } : raw
  // future: if (value.schemaVersion === 1) value = v1ToV2(value) …
  const parsed = boardDocumentSchema.safeParse(value)
  return parsed.success ? (parsed.data as BoardDocument) : null
}

export const boardTitleSchema = z.string().trim().min(1, 'validation.required').max(120, 'validation.tooLong')
