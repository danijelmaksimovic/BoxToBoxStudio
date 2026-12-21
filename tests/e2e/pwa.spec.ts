import { expect, test } from '@playwright/test'

test('app opens without internet after the first visit and says so', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'Playwright WebKit does not run service workers')
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready)
  // the page must be controlled by the worker before going offline
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)

  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Početna' })).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: 'Nema interneta' })).toBeVisible()
  // the board works offline too (scratch board, nothing to load)
  await page.goto('/board/scratch')
  await expect(page.getByTestId('board-canvas')).toBeVisible()

  await context.setOffline(false)
  await expect(page.getByRole('status').filter({ hasText: 'Nema interneta' })).toHaveCount(0)
})

test('settings explain how to install the app', async ({ page }) => {
  await page.goto('/settings')
  await expect(page.getByRole('heading', { name: 'Instalacija' })).toBeVisible()
  await expect(page.getByText(/Dodaj na početni ekran|Instaliraj aplikaciju/).first()).toBeVisible()
})
