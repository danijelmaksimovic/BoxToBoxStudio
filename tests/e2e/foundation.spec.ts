import { expect, test, type Page } from '@playwright/test'

function collectConsoleErrors(page: Page) {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(error.message))
  return errors
}

const isMobile = (page: Page) => (page.viewportSize()?.width ?? 1280) < 1024

test('dashboard loads with branding and no console errors', async ({ page }) => {
  const errors = collectConsoleErrors(page)
  await page.goto('/')
  await expect(page).toHaveTitle('BOX TO BOX')
  await expect(page.getByRole('heading', { level: 1, name: 'Početna' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Novi trening' })).toBeVisible()
  await expect(page.getByText('BOX TO BOX').locator('visible=true').first()).toBeVisible()
  expect(errors).toEqual([])
})

test('main navigation reaches every module', async ({ page }) => {
  await page.goto('/')
  const nav = page.getByRole('navigation', { name: 'Glavna navigacija' }).locator('visible=true')
  const targets: [string, string, string][] = isMobile(page)
    ? [
        ['Treninzi', '/sessions', 'fazi 5'],
        ['Vežbe', '/exercises', 'fazi 4'],
        ['Tabla', '/board', 'fazi 3'],
      ]
    : [
        ['Treninzi', '/sessions', 'fazi 5'],
        ['Vežbe', '/exercises', 'fazi 4'],
        ['Taktička tabla', '/board', 'fazi 3'],
      ]
  for (const [label, path, phase] of targets) {
    await nav.getByRole('link', { name: label, exact: true }).click()
    await expect(page).toHaveURL(path)
    await expect(page.getByText(`Ovaj modul se razvija u ${phase}.`)).toBeVisible()
  }
})

test('legends require a database in local preview mode', async ({ page }) => {
  await page.goto('/legends')
  await expect(page.getByRole('heading', { level: 1, name: 'Legende' })).toBeVisible()
  await expect(page.getByText('Potrebna je baza podataka')).toBeVisible()
})

test('mobile "Više" page links to legends and settings', async ({ page }) => {
  test.skip(!isMobile(page), 'mobile only')
  await page.goto('/')
  await page.getByRole('link', { name: 'Više' }).click()
  await page.getByRole('link', { name: 'Legende' }).click()
  await expect(page).toHaveURL('/legends')
  await page.getByRole('link', { name: 'Više' }).click()
  await page.getByRole('link', { name: 'Podešavanja' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Podešavanja' })).toBeVisible()
})

test('dark theme is applied and survives a reload', async ({ page }) => {
  await page.goto('/settings')
  await page.getByText('Tamna', { exact: true }).click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await page.reload()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await page.getByText('Svetla', { exact: true }).click()
  await expect(page.locator('html')).not.toHaveClass(/dark/)
})

test('deep links and unknown routes work', async ({ page }) => {
  await page.goto('/exercises')
  await expect(page.getByRole('heading', { level: 1, name: 'Vežbe' })).toBeVisible()
  await page.goto('/nepostojeca-stranica')
  await expect(page.getByRole('heading', { name: 'Stranica ne postoji' })).toBeVisible()
})

test('PWA manifest and service worker', async ({ page, browserName }) => {
  const response = await page.request.get('/manifest.webmanifest')
  expect(response.ok()).toBe(true)
  const manifest = await response.json()
  expect(manifest.name).toBe('BOX TO BOX')
  expect(manifest.display).toBe('standalone')
  test.skip(browserName !== 'chromium', 'service worker check runs in Chromium')
  await page.goto('/')
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)
  expect(scope).toBe('http://localhost:4173/')
})

test('no horizontal overflow on the dashboard', async ({ page }) => {
  await page.goto('/')
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
})
