import { z } from 'zod'
import { AppError } from '@/lib/errors'
import { db, run } from '@/lib/db'
import { migrateBoardDocument } from '@/domain/board/schemas'
import type { BoardDocument } from '@/domain/board/types'
import { exerciseFieldsSchema } from '@/domain/exercise/schemas'
import {
  ATTACHMENT_TYPES,
  type AttachmentMime,
  type ExerciseAttachment,
  type ExerciseCategory,
  type ExerciseDetail,
  type ExerciseFields,
  type ExerciseSummary,
} from '@/domain/exercise/types'

const BUCKET = 'attachments'
const num = z.union([z.number(), z.string()]).nullable().transform((v) => (v === null ? null : Number(v)))

const categoryRow = z
  .object({ id: z.string(), name: z.string(), system_key: z.string().nullable(), sort_order: z.number() })
  .transform((r): ExerciseCategory => ({ id: r.id, name: r.name, systemKey: r.system_key, sortOrder: r.sort_order }))

const fieldColumns = {
  title: z.string(),
  category_id: z.string().nullable(),
  age_group: z.string().nullable(),
  players_min: num,
  players_max: num,
  duration_min: num,
  equipment: z.array(z.string()),
  tags: z.array(z.string()),
}

const SUMMARY_COLUMNS = 'id, title, category_id, age_group, players_min, players_max, duration_min, equipment, tags, created_at, updated_at, board:boards(document)'

const summaryRow = z
  .object({ ...fieldColumns, id: z.string(), created_at: z.string(), updated_at: z.string(), board: z.object({ document: z.unknown() }).nullable() })
  .transform(
    (r): ExerciseSummary => ({
      id: r.id,
      title: r.title,
      categoryId: r.category_id,
      ageGroup: r.age_group ?? '',
      playersMin: r.players_min,
      playersMax: r.players_max,
      durationMin: r.duration_min,
      equipment: r.equipment,
      tags: r.tags,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      board: r.board ? migrateBoardDocument(r.board.document) : null,
    }),
  )

const DETAIL_COLUMNS =
  'id, title, category_id, age_group, players_min, players_max, duration_min, area_length_m, area_width_m, equipment, tags, objective, organization, instructions, coaching_points, variations, progressions, notes, updated_at, board:boards(id, legend_id, document, updated_at), attachments:exercise_attachments(id, storage_path, mime_type, size_bytes, caption, sort_order, created_at)'

const attachmentRow = z
  .object({
    id: z.string(),
    storage_path: z.string(),
    mime_type: z.enum(Object.keys(ATTACHMENT_TYPES) as [AttachmentMime, ...AttachmentMime[]]),
    size_bytes: z.number(),
    caption: z.string(),
    sort_order: z.number(),
    created_at: z.string(),
  })
  .transform(
    (r): ExerciseAttachment & { createdAt: string } => ({
      id: r.id,
      storagePath: r.storage_path,
      mimeType: r.mime_type,
      sizeBytes: r.size_bytes,
      caption: r.caption,
      sortOrder: r.sort_order,
      createdAt: r.created_at,
    }),
  )

const detailRow = z
  .object({
    ...fieldColumns,
    id: z.string(),
    updated_at: z.string(),
    area_length_m: num,
    area_width_m: num,
    objective: z.string(),
    organization: z.string(),
    instructions: z.string(),
    coaching_points: z.string(),
    variations: z.string(),
    progressions: z.string(),
    notes: z.string(),
    board: z.object({ id: z.string(), legend_id: z.string().nullable(), document: z.unknown(), updated_at: z.string() }),
    attachments: z.array(attachmentRow),
  })
  .transform((r): ExerciseDetail => {
    const document = migrateBoardDocument(r.board.document)
    if (!document) throw new AppError('errors.unexpectedData')
    return {
      id: r.id,
      updatedAt: r.updated_at,
      versionAt: latest(r.updated_at, r.board.updated_at),
      fields: {
        title: r.title,
        categoryId: r.category_id,
        ageGroup: r.age_group ?? '',
        playersMin: r.players_min,
        playersMax: r.players_max,
        durationMin: r.duration_min,
        areaLengthM: r.area_length_m,
        areaWidthM: r.area_width_m,
        equipment: r.equipment,
        tags: r.tags,
        objective: r.objective,
        organization: r.organization,
        instructions: r.instructions,
        coachingPoints: r.coaching_points,
        variations: r.variations,
        progressions: r.progressions,
        notes: r.notes,
      },
      board: { id: r.board.id, legendId: r.board.legend_id, document },
      attachments: r.attachments
        .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt))
        .map(({ createdAt: _, ...a }) => a),
    }
  })

/** The later of two timestamps (ISO strings from Postgres). */
export const latest = (a: string, b: string) => (Date.parse(a) >= Date.parse(b) ? a : b)

function parse<T>(schema: z.ZodType<T>, row: unknown): T {
  const parsed = schema.safeParse(row)
  if (!parsed.success) throw new AppError('errors.unexpectedData')
  return parsed.data
}

export async function listCategories(): Promise<ExerciseCategory[]> {
  const rows = await run(() => db().from('exercise_categories').select('id, name, system_key, sort_order').order('sort_order').order('name'))
  return (rows ?? []).map((r) => parse(categoryRow, r))
}

export async function listExercises(): Promise<ExerciseSummary[]> {
  const rows = await run(() => db().from('exercises').select(SUMMARY_COLUMNS).is('deleted_at', null).order('updated_at', { ascending: false }))
  return (rows ?? []).map((r) => parse(summaryRow, r))
}

export async function getExercise(id: string): Promise<ExerciseDetail> {
  const row = await run(() => db().from('exercises').select(DETAIL_COLUMNS).eq('id', id).is('deleted_at', null).maybeSingle())
  if (!row) throw new AppError('errors.notFound')
  return parse(detailRow, row)
}

export async function createExercise(input: { title: string; categoryId: string | null; legendId: string | null; document: BoardDocument }): Promise<string> {
  const id = await run(() =>
    db().rpc('create_exercise', { p_title: input.title, p_category_id: input.categoryId, p_legend_id: input.legendId, p_document: input.document }),
  )
  return id as string
}

/** Validates (zod mirrors the database CHECKs) and saves the exercise form. */
export async function saveExerciseFields(id: string, fields: ExerciseFields): Promise<void> {
  const parsed = exerciseFieldsSchema.safeParse(fields)
  if (!parsed.success) throw new AppError('errors.validation')
  const f = parsed.data
  await run(() =>
    db()
      .from('exercises')
      .update({
        title: f.title,
        category_id: f.categoryId,
        age_group: f.ageGroup || null,
        players_min: f.playersMin,
        players_max: f.playersMax,
        duration_min: f.durationMin,
        area_length_m: f.areaLengthM,
        area_width_m: f.areaWidthM,
        equipment: f.equipment,
        tags: f.tags,
        objective: f.objective,
        organization: f.organization,
        instructions: f.instructions,
        coaching_points: f.coachingPoints,
        variations: f.variations,
        progressions: f.progressions,
        notes: f.notes,
      })
      .eq('id', id),
  )
}

export async function deleteExercise(id: string): Promise<void> {
  await run(() => db().rpc('delete_exercise', { p_id: id }))
}

async function ownerId(): Promise<string> {
  const { data } = await db().auth.getSession()
  const id = data.session?.user.id
  if (!id) throw new AppError('errors.generic')
  return id
}

/** Uploads one image to the owner's folder of the exercise, then registers it; the file is removed again if registering fails. */
export async function uploadAttachment(exerciseId: string, file: File, sortOrder: number): Promise<void> {
  const mime = file.type as AttachmentMime
  const ext = ATTACHMENT_TYPES[mime]
  if (!ext) throw new AppError('exercises.attachments.wrongType')
  const path = `${await ownerId()}/${exerciseId}/${crypto.randomUUID()}.${ext}`
  await run(() => db().storage.from(BUCKET).upload(path, file, { contentType: mime, upsert: false }))
  try {
    await run(() =>
      db().from('exercise_attachments').insert({ exercise_id: exerciseId, storage_path: path, mime_type: mime, size_bytes: file.size, sort_order: sortOrder }),
    )
  } catch (error) {
    await db().storage.from(BUCKET).remove([path])
    throw error
  }
}

export async function listAttachments(exerciseId: string): Promise<ExerciseAttachment[]> {
  const rows = await run(() =>
    db()
      .from('exercise_attachments')
      .select('id, storage_path, mime_type, size_bytes, caption, sort_order, created_at')
      .eq('exercise_id', exerciseId)
      .order('sort_order')
      .order('created_at'),
  )
  return (rows ?? []).map((r) => {
    const { createdAt: _, ...rest } = parse(attachmentRow, r)
    return rest
  })
}

export async function updateAttachmentCaption(id: string, caption: string): Promise<void> {
  await run(() => db().from('exercise_attachments').update({ caption: caption.trim().slice(0, 200) }).eq('id', id))
}

export async function deleteAttachment(attachment: ExerciseAttachment): Promise<void> {
  await run(() => db().from('exercise_attachments').delete().eq('id', attachment.id))
  // a leftover file is harmless (private, owner-only); the row is what the app shows
  await db().storage.from(BUCKET).remove([attachment.storagePath])
}

/** Temporary links (1 hour) for showing private images. */
export async function attachmentUrls(paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {}
  const rows = await run(() => db().storage.from(BUCKET).createSignedUrls(paths, 3600))
  const urls: Record<string, string> = {}
  for (const r of rows ?? []) if (r.path && r.signedUrl) urls[r.path] = r.signedUrl
  return urls
}

/** Duplicates exercise and board in the database, then copies the image files. Returns the new id and whether every image was copied. */
export async function duplicateExercise(source: ExerciseDetail, title: string): Promise<{ id: string; imagesCopied: boolean }> {
  const id = (await run(() => db().rpc('duplicate_exercise', { p_id: source.id, p_title: title }))) as string
  let imagesCopied = true
  if (source.attachments.length) {
    const owner = await ownerId()
    for (const a of source.attachments) {
      const path = `${owner}/${id}/${crypto.randomUUID()}.${ATTACHMENT_TYPES[a.mimeType]}`
      try {
        await run(() => db().storage.from(BUCKET).copy(a.storagePath, path))
        await run(() =>
          db().from('exercise_attachments').insert({ exercise_id: id, storage_path: path, mime_type: a.mimeType, size_bytes: a.sizeBytes, caption: a.caption, sort_order: a.sortOrder }),
        )
      } catch {
        imagesCopied = false
      }
    }
  }
  return { id, imagesCopied }
}
