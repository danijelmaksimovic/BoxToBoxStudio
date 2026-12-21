import { expect, test, type Page } from '@playwright/test'

/** Collects Content-Security-Policy violations of the page (blocked scripts, styles, fonts, requests). */
async function watchPolicy(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { violations: string[] }
    w.violations = []
    document.addEventListener('securitypolicyviolation', (e) => w.violations.push(`${e.violatedDirective} ${e.blockedURI}`))
  })
  return () => page.evaluate(() => (window as unknown as { violations: string[] }).violations)
}

test('security headers are sent', async ({ request }) => {
  const response = await request.get('/')
  const headers = response.headers()
  expect(headers['content-security-policy']).toContain("script-src 'self'")
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'")
  expect(headers['x-frame-options']).toBe('DENY')
  expect(headers['x-content-type-options']).toBe('nosniff')
})

test('the whole app works under the Content-Security-Policy', async ({ page }) => {
  const violations = await watchPolicy(page)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  for (const path of ['/', '/legends', '/boards', '/exercises', '/sessions', '/settings', '/board/scratch', '/exercises/scratch']) {
    await page.goto(path)
    await expect(page.locator('main, [data-testid="board-canvas"]').first()).toBeVisible()
  }
  // the board editor: draw something and play an animation step
  await page.getByRole('button', { name: 'Animacija' }).click()
  await page.getByRole('button', { name: 'Nazad na crtanje' }).click()
  expect(await violations()).toEqual([])
  expect(errors).toEqual([])
})

test('PDF and PNG export work under the Content-Security-Policy', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 1280) < 1024, 'desktop download only')
  const violations = await watchPolicy(page)
  await page.goto('/exercises/scratch')
  await page.getByRole('textbox', { name: 'Naziv vežbe' }).fill('Bezbednost')
  const pdf = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Akcije' }).click()
  await page.getByRole('menuitem', { name: 'Preuzmi PDF' }).click()
  expect((await pdf).suggestedFilename()).toBe('vezba-bezbednost.pdf')
  const png = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Akcije' }).click()
  await page.getByRole('menuitem', { name: 'Izvezi sliku (PNG)' }).click()
  await page.getByRole('button', { name: 'Napravi PNG' }).click()
  expect((await png).suggestedFilename()).toBe('tabla-bezbednost.png')
  expect(await violations()).toEqual([])
})
