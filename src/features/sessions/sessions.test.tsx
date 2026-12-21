import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { AuthContext, type AuthContextValue } from '@/app/auth/AuthContext'
import { createBoardDocument } from '@/domain/board/document'
import { emptyExerciseFields, type ExerciseSummary } from '@/domain/exercise/types'
import { createSnapshot } from '@/domain/session/session'
import { emptySessionFields, type SessionDetail, type SessionItem } from '@/domain/session/types'
import * as exerciseApi from '@/features/exercises/api'
import * as legendApi from '@/features/legends/api'
import { Toaster } from '@/ui/Toaster'
import * as api from './api'
import { SessionPage } from './SessionPage'
import { SessionsPage } from './SessionsPage'

vi.mock('./api')
vi.mock('@/features/exercises/api')
vi.mock('@/features/legends/api')

const auth: AuthContextValue = { status: 'signedIn', session: null, signIn: async () => null, signOut: async () => {} }

function item(id: string, title: string, patch: Partial<SessionItem> = {}): SessionItem {
  return {
    id,
    position: 0,
    sourceExerciseId: `ex-${id}`,
    sourceUpdatedAt: '2026-12-01T10:00:00Z',
    sourceDeleted: false,
    snapshot: createSnapshot({ ...emptyExerciseFields(title), categoryId: 'cat-rondo' }, null, createBoardDocument('half')),
    durationMin: 10,
    sessionNotes: '',
    snapshotTakenAt: '2026-12-01T10:00:00Z',
    ...patch,
  }
}

const library: ExerciseSummary = {
  id: 'ex-new',
  title: 'Završnica sa krila',
  categoryId: null,
  ageGroup: '',
  playersMin: 8,
  playersMax: 12,
  durationMin: 20,
  equipment: [],
  tags: [],
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
  board: createBoardDocument('half'),
}

let session: SessionDetail

function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter(
    [
      { path: '/sessions', element: <SessionsPage /> },
      { path: '/sessions/:sessionId', element: <SessionPage /> },
      { path: '/sessions/:sessionId/items/:itemId', element: <p>item editor</p> },
    ],
    { initialEntries: [path] },
  )
  render(
    <QueryClientProvider client={client}>
      <AuthContext.Provider value={auth}>
        <RouterProvider router={router} />
        <Toaster />
      </AuthContext.Provider>
    </QueryClientProvider>,
  )
  return router
}

beforeEach(() => {
  vi.resetAllMocks()
  session = {
    id: 's1',
    updatedAt: '2026-12-01T10:00:00Z',
    fields: emptySessionFields('Utorak', '2026-12-22'),
    items: [
      item('a', 'Rondo 4v2'),
      item('b', 'Igra 7v7', { position: 1, durationMin: 25, sourceUpdatedAt: '2026-12-05T10:00:00Z' }),
      item('c', 'Stara vežba', { position: 2, durationMin: null, sourceDeleted: true }),
    ],
  }
  vi.mocked(api.listSessions).mockResolvedValue([
    { id: 's1', title: 'Utorak', sessionDate: '2026-12-22', itemCount: 3, totalMinutes: 35, updatedAt: '2026-12-01T10:00:00Z' },
    { id: 's2', title: 'Četvrtak', sessionDate: '2026-12-24', itemCount: 1, totalMinutes: 15, updatedAt: '2026-12-01T10:00:00Z' },
  ])
  vi.mocked(api.getSession).mockImplementation(async () => session)
  vi.mocked(api.saveSessionFields).mockResolvedValue()
  vi.mocked(api.updateItem).mockResolvedValue()
  vi.mocked(api.addExerciseToSession).mockResolvedValue('d')
  vi.mocked(api.saveItemToLibrary).mockResolvedValue('ex-b')
  vi.mocked(exerciseApi.listExercises).mockResolvedValue([library])
  vi.mocked(exerciseApi.listCategories).mockResolvedValue([{ id: 'cat-rondo', name: 'Rondo', systemKey: 'rondo', sortOrder: 3 }])
  vi.mocked(legendApi.listLegendsWithBootstrap).mockResolvedValue([])
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true
  }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false
  }
})

describe('training sessions', () => {
  it('lists sessions by date and searches without diacritics', async () => {
    renderAt('/sessions')
    const links = await screen.findAllByRole('link', { name: /Utorak|Četvrtak/ })
    expect(links.map((l) => l.textContent)).toEqual(['Četvrtak', 'Utorak'])
    expect(screen.getByText(/3 vežbe · 35 minuta/)).toBeInTheDocument()
    await userEvent.type(screen.getByPlaceholderText('Pretraži treninge…'), 'cetvrtak')
    expect(screen.queryByRole('link', { name: 'Utorak' })).not.toBeInTheDocument()
  })

  it('shows items with total time and the state of the library original', async () => {
    renderAt('/sessions/s1')
    expect(await screen.findByRole('button', { name: 'Rondo 4v2' })).toBeInTheDocument()
    expect(screen.getByText('3 vežbe · Ukupno: 35 minuta')).toBeInTheDocument()
    expect(screen.getByText('izmenjena u biblioteci')).toBeInTheDocument()
    expect(screen.getByText('original obrisan')).toBeInTheDocument()
    expect(await screen.findAllByText('Rondo')).toHaveLength(3)
  })

  it('saves item duration and notes on leaving the field', async () => {
    renderAt('/sessions/s1')
    const [duration] = await screen.findAllByRole('spinbutton', { name: 'Trajanje (min)' })
    await userEvent.clear(duration!)
    await userEvent.type(duration!, '15')
    await userEvent.type(screen.getAllByRole('textbox', { name: 'Napomena za ovaj trening' })[0]!, 'Dva dodira')
    await userEvent.tab()
    await waitFor(() => expect(api.updateItem).toHaveBeenCalledWith('a', { durationMin: 15 }))
    await waitFor(() => expect(api.updateItem).toHaveBeenCalledWith('a', { sessionNotes: 'Dva dodira' }))
  })

  it('adds an exercise from the library', async () => {
    renderAt('/sessions/s1')
    await userEvent.click(await screen.findByRole('button', { name: 'Dodaj iz biblioteke' }))
    const dialog = screen.getByRole('dialog')
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Dodaj: Završnica sa krila' }))
    await waitFor(() => expect(api.addExerciseToSession).toHaveBeenCalledWith('s1', 'ex-new'))
    expect(await screen.findByText('Dodato: Završnica sa krila')).toBeInTheDocument()
  })

  it('saves a session copy to the library only as new when the original is deleted', async () => {
    renderAt('/sessions/s1')
    await userEvent.click(await screen.findByRole('button', { name: 'Akcije: Stara vežba' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Sačuvaj u biblioteku' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).queryByRole('button', { name: 'Ažuriraj original' })).not.toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Sačuvaj kao novu vežbu' }))
    await waitFor(() => expect(api.saveItemToLibrary).toHaveBeenCalledWith(expect.objectContaining({ id: 'c' }), 'new'))
  })

  it('autosaves the session form and blocks invalid values', async () => {
    renderAt('/sessions/s1')
    const players = await screen.findByLabelText('Broj igrača')
    await userEvent.type(players, '99')
    await waitFor(() => expect(screen.getByRole('status', { name: 'Proveri polja' })).toBeInTheDocument(), { timeout: 3000 })
    expect(api.saveSessionFields).not.toHaveBeenCalled()
    await userEvent.clear(players)
    await userEvent.type(players, '16')
    await waitFor(() => expect(api.saveSessionFields).toHaveBeenCalledWith('s1', expect.objectContaining({ playerCount: 16, title: 'Utorak' })), { timeout: 3000 })
  })
})
