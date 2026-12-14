import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { AuthContext, type AuthContextValue } from '@/app/auth/AuthContext'
import { defaultLegendPayload } from '@/domain/legend/defaultLegend'
import type { LegendDetail } from '@/domain/legend/types'
import { Toaster } from '@/ui/Toaster'
import * as api from './api'
import { LegendEditorPage } from './LegendEditorPage'
import { LegendsPage } from './LegendsPage'

vi.mock('./api')

/** Turns the default legend payload into what the API returns. */
function makeLegend(): LegendDetail {
  const payload = defaultLegendPayload()
  return {
    id: 'legend-1',
    name: payload.legend.name,
    description: payload.legend.description,
    isDefault: true,
    sortOrder: 0,
    createdAt: '2026-12-14T10:00:00Z',
    updatedAt: '2026-12-14T10:00:00Z',
    categories: payload.categories.map((c) => ({ id: `cat-${c.key}`, legendId: 'legend-1', name: c.name, systemKey: c.systemKey, sortOrder: c.sortOrder })),
    symbols: payload.symbols.map((s, index) => {
      const { categoryKey, ...rest } = s
      return { ...rest, id: `sym-${index}`, legendId: 'legend-1', categoryId: `cat-${categoryKey}`, updatedAt: '' }
    }),
  }
}

const auth: AuthContextValue = { status: 'signedIn', session: null, signIn: async () => null, signOut: async () => {} }

function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter(
    [
      { path: '/legends', element: <LegendsPage /> },
      { path: '/legends/:legendId', element: <LegendEditorPage /> },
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

let legend: LegendDetail

beforeEach(() => {
  vi.resetAllMocks()
  legend = makeLegend()
  vi.mocked(api.getLegend).mockImplementation(async () => legend)
  vi.mocked(api.listLegendsWithBootstrap).mockImplementation(async () => [legend])
  vi.mocked(api.getSymbolUsage).mockResolvedValue(0)
  // jsdom has no <dialog> modal support
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true
  }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false
  }
})

describe('legend list', () => {
  it('shows legends with default badge and symbol count', async () => {
    renderAt('/legends')
    expect(await screen.findByRole('link', { name: 'Default Football Legend' })).toBeInTheDocument()
    expect(screen.getByText('Podrazumevana')).toBeInTheDocument()
    expect(screen.getByText(`${legend.symbols.length} simbola`)).toBeInTheDocument()
  })

  it('creates a legend and opens it', async () => {
    vi.mocked(api.createLegend).mockResolvedValue('legend-2')
    const router = renderAt('/legends')
    await userEvent.click(await screen.findByRole('button', { name: 'Nova legenda' }))
    await userEvent.type(screen.getByLabelText('Naziv'), 'Moja sveska')
    await userEvent.click(screen.getByRole('button', { name: 'Napravi' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/legends/legend-2'))
    expect(api.createLegend).toHaveBeenCalledWith({ name: 'Moja sveska', description: '' })
  })
})

describe('legend editor', () => {
  it('groups symbols by category and filters by search (diacritics-insensitive)', async () => {
    renderAt('/legends/legend-1')
    expect(await screen.findByRole('heading', { level: 1, name: /Default Football Legend/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Oprema/ })).toBeInTheDocument()
    await userEvent.type(screen.getByPlaceholderText('Pretraži simbole…'), 'cunj')
    expect(screen.getByText('Čunj')).toBeInTheDocument()
    expect(screen.queryByText('Igrač')).not.toBeInTheDocument()
  })

  it('validates and creates a symbol', async () => {
    vi.mocked(api.createSymbol).mockResolvedValue('new-symbol')
    renderAt('/legends/legend-1')
    await userEvent.click(await screen.findByRole('button', { name: 'Novi simbol' }))
    const dialog = screen.getByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Sačuvaj' }))
    expect(within(dialog).getByText('Obavezno polje.')).toBeInTheDocument()
    expect(api.createSymbol).not.toHaveBeenCalled()

    await userEvent.type(within(dialog).getByLabelText('Naziv'), 'Kapiten')
    await userEvent.type(within(dialog).getByLabelText('Oznaka (do 4 znaka)'), 'K')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Sačuvaj' }))
    await waitFor(() => expect(api.createSymbol).toHaveBeenCalledTimes(1))
    const [legendId, input, sortOrder] = vi.mocked(api.createSymbol).mock.calls[0]!
    expect(legendId).toBe('legend-1')
    expect(input).toMatchObject({ name: 'Kapiten', label: 'K', shape: 'circle', categoryId: 'cat-players' })
    expect(sortOrder).toBe(1)
    expect(await screen.findByText('Simbol je dodat.')).toBeInTheDocument()
  })

  it('warns about usage before deleting a symbol', async () => {
    vi.mocked(api.getSymbolUsage).mockResolvedValue(3)
    vi.mocked(api.deleteSymbol).mockResolvedValue()
    renderAt('/legends/legend-1')
    await userEvent.click(await screen.findByRole('button', { name: 'Akcije: Igrač' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Obriši' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/Koristi se na 3 table/)).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Obriši' }))
    await waitFor(() => expect(api.deleteSymbol).toHaveBeenCalledWith('sym-0'))
  })

  it('shows server business errors as messages', async () => {
    const { AppError } = await import('@/lib/errors')
    vi.mocked(api.deleteLegend).mockRejectedValue(new AppError('errors.lastLegend'))
    renderAt('/legends/legend-1')
    await userEvent.click(await screen.findByRole('button', { name: 'Akcije: Default Football Legend' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Obriši legendu' }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Obriši' }))
    expect(await screen.findByText('Poslednja legenda ne može da se obriše.')).toBeInTheDocument()
  })
})
