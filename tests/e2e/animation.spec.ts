import { expect, test, type Page } from '@playwright/test'

const isMobile = (page: Page) => (page.viewportSize()?.width ?? 1280) < 1024

async function openScratchWithPlayer(page: Page) {
  await page.goto('/board/scratch')
  await expect(page.getByTestId('board-canvas')).toBeVisible()
  if (isMobile(page)) {
    await page.getByRole('button', { name: 'Simboli' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Igrač', exact: true }).click()
  } else {
    await page.getByRole('complementary', { name: 'Simboli' }).getByRole('button', { name: 'Igrač', exact: true }).click()
  }
  const box = (await page.getByTestId('board-canvas').boundingBox())!
  const p = { x: box.x + box.width * 0.4, y: box.y + box.height * 0.4 }
  if (isMobile(page)) await page.touchscreen.tap(p.x, p.y)
  else await page.mouse.click(p.x, p.y)
  await page.getByRole('button', { name: 'Prekini' }).click()
  await expect(page.locator('[data-kind="symbol"]')).toHaveCount(1)
}

const center = async (page: Page) => {
  const b = (await page.locator('[data-kind="symbol"]').first().boundingBox())!
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}

test('scratch board: animate a player step by step and play it', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await openScratchWithPlayer(page)
  const drawn = await center(page)

  await page.getByRole('button', { name: 'Animacija', exact: true }).click()
  await expect(page.getByText(/Ova tabla još nema animaciju/)).toBeVisible()
  await page.getByRole('button', { name: 'Nova animacija' }).click()
  const steps = page.getByRole('tablist', { name: 'Koraci animacije' })
  await expect(steps.getByRole('tab', { name: '1' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('status').filter({ hasText: 'Korak 1' })).toBeVisible()

  if (!isMobile(page)) {
    // move the player in step 1 (touch drag is checked on real devices)
    const start = await center(page)
    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    await page.mouse.move(start.x + 120, start.y + 20, { steps: 6 })
    await page.mouse.up()
    expect((await center(page)).x - start.x).toBeGreaterThan(90)

    // "Početak" is the board as drawn
    await steps.getByRole('tab', { name: 'Početak' }).click()
    expect(Math.abs((await center(page)).x - start.x)).toBeLessThan(2)

    // playing ends on step 1 with the player moved
    await page.getByRole('button', { name: 'Pusti', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Pauza' })).toBeVisible()
    await expect(page.getByRole('status').filter({ hasText: 'Korak 1' })).toBeVisible({ timeout: 5000 })
    await expect(steps.getByRole('tab', { name: '1' })).toHaveAttribute('aria-selected', 'true')
    expect((await center(page)).x - start.x).toBeGreaterThan(90)

    // the drawing itself did not move; undo removes the step's move
    await page.getByRole('button', { name: 'Nazad na crtanje' }).click()
    expect(Math.abs((await center(page)).x - drawn.x)).toBeLessThan(2)
    await page.getByRole('button', { name: 'Animacija', exact: true }).click()
    await page.getByRole('button', { name: 'Poništi' }).click()
    expect(Math.abs((await center(page)).x - start.x)).toBeLessThan(2)
  }

  await page.getByRole('button', { name: 'Dodaj korak' }).click()
  await expect(steps.getByRole('tab', { name: '2' })).toHaveAttribute('aria-selected', 'true')

  await page.getByRole('button', { name: 'Prikaz preko celog ekrana' }).click()
  const presentation = page.getByRole('dialog', { name: /Prikaz preko celog ekrana/ })
  await expect(presentation).toBeVisible()
  await expect(presentation.getByText('Korak 2 / 2')).toBeVisible()
  await presentation.getByRole('button', { name: 'Zatvori prikaz' }).click()
  await expect(presentation).toHaveCount(0)
  expect(errors).toEqual([])
})
