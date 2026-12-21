import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { AuthContext, type AuthContextValue } from '@/app/auth/AuthContext'
import { createBoardDocument } from '@/domain/board/document'
import { defaultLegendPayload } from '@/domain/legend/defaultLegend'
import { payloadToDetail } from '@/domain/legend/local'
import { emptyExerciseFields, type ExerciseDetail, type ExerciseSummary } from '@/domain/exercise/types'
import * as boardApi from '@/features/board/api'
import * as legendApi from '@/features/legends/api'
import { Toaster } from '@/ui/Toaster'
import * as api from './api'
import { ExerciseEditorPage } from './ExerciseEditorPage'
import { ExercisesPage } from './ExercisesPage'

vi.mock('./api')
vi.mock('@/features/board/api')
vi.mock('@/features/legends/api')

const auth: AuthContextValue = { status: 'signedIn', session: null, signIn: async () => null, signOut: async () => {} }
const legend = { ...payloadToDetail(defaultLegendPayload(), 'legend-1'), isDefault: true }
const categories = [
  { id: 'cat-rondo', name: 'Rondo', systemKey: 'rondo', sortOrder: 3 },
  { id: 'cat-finishing', name: 'Završnica', systemKey: 'finishing', sortOrder: 5 },
]

function summary(id: string, patch: Partial<ExerciseSummary>): ExerciseSummary {
  return {
    id,
    title: id,
    categoryId: null,
    ageGroup: '',
    playersMin: null,
    playersMax: null,
    durationMin: null,
    equipment: [],
    tags: [],
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
    board: createBoardDocument('half'),
    ...patch,
  }
}

const detail: ExerciseDetail = {
  id: 'ex-1',
  updatedAt: '2026-12-01T10:00:00Z',
  versionAt: '2026-12-01T10:00:00Z',
  fields: { ...emptyExerciseFields('Rondo 4v2', 'cat-rondo'), durationMin: 12 },
  board: { id: 'board-1', legendId: 'legend-1', document: createBoardDocument('half') },
  attachments: [],
}

function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter(
    [
      { path: '/exercises', element: <ExercisesPage /> },
      { path: '/exercises/:exerciseId', element: <ExerciseEditorPage /> },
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
  vi.mocked(api.listCategories).mockResolvedValue(categories)
  vi.mocked(api.listExercises).mockResolvedValue([
    summary('Rondo 4v2', { categoryId: 'cat-rondo', durationMin: 12, playersMin: 6, playersMax: 6, tags: ['pres'], updatedAt: '2026-12-03T10:00:00Z' }),
    summary('Završnica sa krila', { categoryId: 'cat-finishing', durationMin: 20, playersMin: 8, playersMax: 14 }),
  ])
  vi.mocked(api.getExercise).mockResolvedValue(detail)
  vi.mocked(api.listAttachments).mockResolvedValue([])
  vi.mocked(api.saveExerciseFields).mockResolvedValue()
  vi.mocked(api.uploadAttachment).mockResolvedValue()
  vi.mocked(boardApi.saveBoard).mockResolvedValue()
  vi.mocked(legendApi.listLegendsWithBootstrap).mockResolvedValue([legend])
  vi.mocked(legendApi.getLegend).mockResolvedValue(legend)
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true
  }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false
  }
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
})

describe('exercise library', () => {
  it('lists exercises and searches without diacritics', async () => {
    const router = renderAt('/exercises')
    expect(await screen.findByRole('link', { name: 'Rondo 4v2' })).toBeInTheDocument()
    expect(screen.getByText('2 vežbe')).toBeInTheDocument()
    expect(screen.getByText('6 igrača')).toBeInTheDocument()
    expect(screen.getByText('8–14 igrača')).toBeInTheDocument()

    await userEvent.type(screen.getByPlaceholderText('Pretraži naziv ili tag…'), 'zavrsnica')
    expect(screen.getByText('1 vežba')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Rondo 4v2' })).not.toBeInTheDocument()
    expect(router.state.location.search).toBe('?q=zavrsnica')
  })

  it('filters by category and duration', async () => {
    renderAt('/exercises')
    await userEvent.click(await screen.findByRole('button', { name: 'Filteri' }))
    const dialog = screen.getByRole('dialog')
    await userEvent.selectOptions(within(dialog).getByLabelText('Kategorija'), 'Rondo')
    expect(screen.getByText('1 vežba')).toBeInTheDocument()
    await userEvent.selectOptions(within(dialog).getByLabelText('Kategorija'), '')
    await userEvent.type(within(dialog).getByLabelText('Trajanje od (min)'), '15')
    expect(screen.getAllByRole('link', { name: 'Završnica sa krila' })).toHaveLength(1)
    expect(screen.queryByRole('link', { name: 'Rondo 4v2' })).not.toBeInTheDocument()
  })
})

describe('exercise editor', () => {
  it('shows tabs on phones and autosaves valid fields only', async () => {
    renderAt('/exercises/ex-1')
    expect(await screen.findByRole('textbox', { name: 'Naziv vežbe' })).toHaveValue('Rondo 4v2')
    expect(screen.getByRole('application')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('tab', { name: 'Organizacija' }))
    await userEvent.type(screen.getByLabelText('Igrača od'), '10')
    await userEvent.type(screen.getByLabelText('Igrača do'), '4')
    expect(screen.getByText('Najmanji broj igrača ne može biti veći od najvećeg.')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('status', { name: 'Proveri polja' })).toBeInTheDocument(), { timeout: 3000 })
    expect(api.saveExerciseFields).not.toHaveBeenCalled()

    await userEvent.clear(screen.getByLabelText('Igrača do'))
    await userEvent.type(screen.getByLabelText('Igrača do'), '12')
    await userEvent.click(screen.getByRole('button', { name: 'Lopte' }))
    await waitFor(() => expect(api.saveExerciseFields).toHaveBeenCalled(), { timeout: 3000 })
    expect(vi.mocked(api.saveExerciseFields).mock.calls.at(-1)).toEqual([
      'ex-1',
      expect.objectContaining({ title: 'Rondo 4v2', playersMin: 10, playersMax: 12, equipment: ['Lopte'], durationMin: 12 }),
    ])
    expect(boardApi.saveBoard).not.toHaveBeenCalled()
  }, 10_000)

  it('checks images before uploading them', async () => {
    renderAt('/exercises/ex-1')
    await userEvent.click(await screen.findByRole('tab', { name: 'Prilozi' }))
    expect(await screen.findByText('Još nema priloga.')).toBeInTheDocument()
    const input = screen.getByTestId('attachment-input')
    const gif = new File(['x'], 'slika.gif', { type: 'image/gif' })
    const png = new File(['x'], 'teren.png', { type: 'image/png' })
    await userEvent.upload(input, [gif, png], { applyAccept: false })
    expect(await screen.findByText(/Slika „slika.gif“ nije dodata/)).toBeInTheDocument()
    await waitFor(() => expect(api.uploadAttachment).toHaveBeenCalledTimes(1))
    expect(vi.mocked(api.uploadAttachment).mock.calls[0]).toEqual(['ex-1', png, 0])
  })
})
