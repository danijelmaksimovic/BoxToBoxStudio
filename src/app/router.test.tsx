import { describe, expect, it } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { AuthProvider } from './auth/AuthProvider'
import { routes } from './router'
import { ThemeProvider } from './theme/ThemeProvider'

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(
    <ThemeProvider>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </ThemeProvider>,
  )
  return router
}

describe('app routes (local preview mode, no Supabase)', () => {
  it('renders the dashboard with quick actions', async () => {
    renderAt('/')
    expect(await screen.findByRole('heading', { level: 1, name: 'Početna' })).toBeInTheDocument()
    for (const label of ['Novi trening', 'Nova vežba', 'Otvori taktičku tablu', 'Biblioteka vežbi', 'Upravljaj legendama']) {
      expect(screen.getByRole('link', { name: label })).toBeInTheDocument()
    }
    expect(screen.getByRole('note')).toHaveTextContent('Lokalni prikaz')
  })

  it('navigates via the sidebar', async () => {
    const router = renderAt('/')
    const [sidebar] = await screen.findAllByRole('navigation', { name: 'Glavna navigacija' })
    await userEvent.click(within(sidebar!).getByRole('link', { name: 'Legende' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/legends'))
    expect(await screen.findByText('Potrebna je baza podataka')).toBeInTheDocument()
  })

  it('switches the theme in settings', async () => {
    renderAt('/settings')
    await userEvent.click(screen.getByRole('radio', { name: 'Tamna' }))
    expect(document.documentElement).toHaveClass('dark')
    expect(localStorage.getItem('btb.theme')).toBe('dark')
    await userEvent.click(screen.getByRole('radio', { name: 'Svetla' }))
    expect(document.documentElement).not.toHaveClass('dark')
  })

  it('shows a not-found page for unknown routes', () => {
    renderAt('/does-not-exist')
    expect(screen.getByRole('heading', { name: 'Stranica ne postoji' })).toBeInTheDocument()
  })

  it('redirects /login to the dashboard when no login is required', async () => {
    const router = renderAt('/login')
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
  })
})
