import { z } from 'zod'
import { AppError } from '@/lib/errors'
import { db, run } from '@/lib/db'
import { migrateBoardDocument } from '@/domain/board/schemas'
import type { BoardDocument, BoardSummary } from '@/domain/board/types'

const boardRow = z
  .object({ id: z.string(), title: z.string(), legend_id: z.string().nullable(), document: z.unknown(), updated_at: z.string() })
  .transform((r): BoardSummary => {
    const document = migrateBoardDocument(r.document)
    if (!document) throw new AppError('errors.unexpectedData')
    return { id: r.id, title: r.title, legendId: r.legend_id, document, updatedAt: r.updated_at }
  })

const COLUMNS = 'id, title, legend_id, document, updated_at'

function parseRow(row: unknown): BoardSummary {
  const parsed = boardRow.safeParse(row)
  if (!parsed.success) throw new AppError('errors.unexpectedData')
  return parsed.data
}

export type BoardInput = { title: string; legendId: string | null; document: BoardDocument }

export async function listBoards(): Promise<BoardSummary[]> {
  const rows = await run(() =>
    db().from('boards').select(COLUMNS).eq('kind', 'standalone').is('deleted_at', null).order('updated_at', { ascending: false }),
  )
  return (rows ?? []).map(parseRow)
}

export async function getBoard(id: string): Promise<BoardSummary> {
  const row = await run(() => db().from('boards').select(COLUMNS).eq('id', id).is('deleted_at', null).maybeSingle())
  if (!row) throw new AppError('errors.notFound')
  return parseRow(row)
}

export async function createBoard(input: BoardInput): Promise<string> {
  const row = await run(() =>
    db().from('boards').insert({ title: input.title, legend_id: input.legendId, document: input.document }).select('id').single(),
  )
  return (row as { id: string }).id
}

export async function saveBoard(id: string, input: BoardInput): Promise<void> {
  await run(() => db().from('boards').update({ title: input.title, legend_id: input.legendId, document: input.document }).eq('id', id))
}

export async function deleteBoard(id: string): Promise<void> {
  await run(() => db().from('boards').update({ deleted_at: new Date().toISOString() }).eq('id', id))
}
