import { z } from 'zod'
import { AppError } from '@/lib/errors'
import { db, run } from '@/lib/db'
import { saveBoard } from '@/features/board/api'
import { createExercise, getExercise, latest, saveExerciseFields } from '@/features/exercises/api'
import { parseSnapshot, sessionFieldsSchema } from '@/domain/session/schemas'
import { createSnapshot } from '@/domain/session/session'
import type { ExerciseSnapshot, SessionDetail, SessionFields, SessionItem, SessionSummary } from '@/domain/session/types'

const num = z.number().nullable()

const SUMMARY_COLUMNS = 'id, title, session_date, updated_at, items:session_exercises(duration_min)'
const ITEM_COLUMNS =
  'id, position, source_exercise_id, snapshot, duration_min, session_notes, snapshot_taken_at, source:exercises(updated_at, deleted_at, board:boards(updated_at))'
const DETAIL_COLUMNS = `id, title, session_date, age_group, player_count, objective, notes, updated_at, items:session_exercises(${ITEM_COLUMNS})`

const summaryRow = z
  .object({ id: z.string(), title: z.string(), session_date: z.string().nullable(), updated_at: z.string(), items: z.array(z.object({ duration_min: num })) })
  .transform(
    (r): SessionSummary => ({
      id: r.id,
      title: r.title,
      sessionDate: r.session_date,
      updatedAt: r.updated_at,
      itemCount: r.items.length,
      totalMinutes: r.items.reduce((sum, i) => sum + (i.duration_min ?? 0), 0),
    }),
  )

const itemRow = z
  .object({
    id: z.string(),
    position: z.number(),
    source_exercise_id: z.string().nullable(),
    snapshot: z.unknown(),
    duration_min: num,
    session_notes: z.string(),
    snapshot_taken_at: z.string(),
    source: z.object({ updated_at: z.string(), deleted_at: z.string().nullable(), board: z.object({ updated_at: z.string() }).nullable() }).nullable(),
  })
  .transform((r): SessionItem => {
    const snapshot = parseSnapshot(r.snapshot)
    if (!snapshot) throw new AppError('errors.unexpectedData')
    return {
      id: r.id,
      position: r.position,
      sourceExerciseId: r.source_exercise_id,
      sourceUpdatedAt: r.source ? latest(r.source.updated_at, r.source.board?.updated_at ?? r.source.updated_at) : null,
      sourceDeleted: r.source?.deleted_at != null,
      snapshot,
      durationMin: r.duration_min,
      sessionNotes: r.session_notes,
      snapshotTakenAt: r.snapshot_taken_at,
    }
  })

const detailRow = z
  .object({
    id: z.string(),
    title: z.string(),
    session_date: z.string().nullable(),
    age_group: z.string().nullable(),
    player_count: num,
    objective: z.string(),
    notes: z.string(),
    updated_at: z.string(),
    items: z.array(itemRow),
  })
  .transform(
    (r): SessionDetail => ({
      id: r.id,
      updatedAt: r.updated_at,
      fields: { title: r.title, sessionDate: r.session_date, ageGroup: r.age_group ?? '', playerCount: r.player_count, objective: r.objective, notes: r.notes },
      items: r.items.sort((a, b) => a.position - b.position),
    }),
  )

function parse<T>(schema: z.ZodType<T>, row: unknown): T {
  const parsed = schema.safeParse(row)
  if (!parsed.success) throw new AppError('errors.unexpectedData')
  return parsed.data
}

export async function listSessions(): Promise<SessionSummary[]> {
  const rows = await run(() => db().from('training_sessions').select(SUMMARY_COLUMNS).is('deleted_at', null))
  return (rows ?? []).map((r) => parse(summaryRow, r))
}

export async function getSession(id: string): Promise<SessionDetail> {
  const row = await run(() => db().from('training_sessions').select(DETAIL_COLUMNS).eq('id', id).is('deleted_at', null).maybeSingle())
  if (!row) throw new AppError('errors.notFound')
  return parse(detailRow, row)
}

export async function createSession(title: string, sessionDate: string | null): Promise<string> {
  const row = await run(() => db().from('training_sessions').insert({ title, session_date: sessionDate }).select('id').single())
  return (row as { id: string }).id
}

export async function saveSessionFields(id: string, fields: SessionFields): Promise<void> {
  const parsed = sessionFieldsSchema.safeParse(fields)
  if (!parsed.success) throw new AppError('errors.validation')
  const f = parsed.data
  await run(() =>
    db()
      .from('training_sessions')
      .update({ title: f.title, session_date: f.sessionDate, age_group: f.ageGroup || null, player_count: f.playerCount, objective: f.objective, notes: f.notes })
      .eq('id', id),
  )
}

export async function duplicateSession(id: string, title: string): Promise<string> {
  return (await run(() => db().rpc('duplicate_training_session', { p_id: id, p_title: title }))) as string
}

export async function deleteSession(id: string): Promise<void> {
  await run(() => db().from('training_sessions').update({ deleted_at: new Date().toISOString() }).eq('id', id))
}

/** Copies the current library version of an exercise into the session (appended at the end). */
export async function addExerciseToSession(sessionId: string, exerciseId: string): Promise<string> {
  const ex = await getExercise(exerciseId)
  const row = await run(() =>
    db()
      .from('session_exercises')
      .insert({
        session_id: sessionId,
        source_exercise_id: ex.id,
        snapshot: createSnapshot(ex.fields, ex.board.legendId, ex.board.document),
        duration_min: ex.fields.durationMin,
        snapshot_taken_at: ex.versionAt,
      })
      .select('id')
      .single(),
  )
  return (row as { id: string }).id
}

export async function updateItem(id: string, patch: { durationMin?: number | null; sessionNotes?: string }): Promise<void> {
  const values: Record<string, unknown> = {}
  if (patch.durationMin !== undefined) values.duration_min = patch.durationMin
  if (patch.sessionNotes !== undefined) values.session_notes = patch.sessionNotes.slice(0, 2000)
  await run(() => db().from('session_exercises').update(values).eq('id', id))
}

/** Saves edits made inside the session (the library is not touched). */
export async function saveItemSnapshot(id: string, snapshot: ExerciseSnapshot): Promise<void> {
  await run(() => db().from('session_exercises').update({ snapshot }).eq('id', id))
}

export async function removeItem(id: string): Promise<void> {
  await run(() => db().from('session_exercises').delete().eq('id', id))
}

export async function reorderItems(sessionId: string, ids: string[]): Promise<void> {
  await run(() => db().rpc('reorder_session_items', { p_session_id: sessionId, p_ids: ids }))
}

/** Replaces the session copy with the current library version. */
export async function refreshItem(item: SessionItem): Promise<void> {
  if (!item.sourceExerciseId) throw new AppError('errors.notFound')
  const ex = await getExercise(item.sourceExerciseId)
  await run(() =>
    db()
      .from('session_exercises')
      .update({ snapshot: createSnapshot(ex.fields, ex.board.legendId, ex.board.document), snapshot_taken_at: ex.versionAt })
      .eq('id', item.id),
  )
}

/** Writes the session copy back to the library: into the original, or as a new exercise that the item then refers to. */
export async function saveItemToLibrary(item: SessionItem, mode: 'original' | 'new'): Promise<string> {
  const { fields, legendId, document } = item.snapshot
  let exerciseId: string
  if (mode === 'original') {
    if (!item.sourceExerciseId) throw new AppError('errors.notFound')
    exerciseId = item.sourceExerciseId
    const source = await getExercise(exerciseId)
    await saveExerciseFields(exerciseId, fields)
    await saveBoard(source.board.id, { title: fields.title, legendId, document })
  } else {
    exerciseId = await createExercise({ title: fields.title, categoryId: fields.categoryId, legendId, document })
    await saveExerciseFields(exerciseId, fields)
  }
  const saved = await getExercise(exerciseId)
  await run(() => db().from('session_exercises').update({ source_exercise_id: exerciseId, snapshot_taken_at: saved.versionAt }).eq('id', item.id))
  return exerciseId
}
