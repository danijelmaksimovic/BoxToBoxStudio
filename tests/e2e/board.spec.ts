import { expect, test, type Page } from '@playwright/test'

const isMobile = (page: Page) => (page.viewportSize()?.width ?? 1280) < 1024

async function openScratch(page: Page) {
  await page.goto('/board')
  await expect(page.getByText('Potrebna je baza podataka')).toBeVisible()
  await page.getByRole('link', { name: 'Isprobaj tablu' }).click()
  await expect(page).toHaveURL('/board/scratch')
  await expect(page.getByTestId('board-canvas')).toBeVisible()
}

/** Arms the "Igrač" symbol (palette column on desktop, sheet on phones). */
async function pickPlayer(page: Page) {
  if (isMobile(page)) {
    await page.getByRole('button', { name: 'Simboli' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Igrač', exact: true }).click()
  } else {
    await page.getByRole('complementary', { name: 'Simboli' }).getByRole('button', { name: 'Igrač', exact: true }).click()
  }
}

async function canvasPoint(page: Page, fx: number, fy: number) {
  const box = (await page.getByTestId('board-canvas').boundingBox())!
  return { x: box.x + box.width * fx, y: box.y + box.height * fy }
}

async function tapAt(page: Page, p: { x: number; y: number }) {
  if (isMobile(page)) await page.touchscreen.tap(p.x, p.y)
  else await page.mouse.click(p.x, p.y)
}

const symbols = (page: Page) => page.locator('[data-kind="symbol"]')

test('scratch board: place, move, undo and delete a player', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await openScratch(page)
  await pickPlayer(page)
  await expect(page.getByRole('status').filter({ hasText: 'Dodirni teren da postaviš: Igrač' })).toBeVisible()

  const a = await canvasPoint(page, 0.4, 0.4)
  await tapAt(page, a)
  await tapAt(page, await canvasPoint(page, 0.6, 0.6))
  await expect(symbols(page)).toHaveCount(2)

  await page.getByRole('button', { name: 'Prekini' }).click()
  // drag the first player (mouse on desktop; touch drag is covered on real devices)
  if (!isMobile(page)) {
    const before = await symbols(page).first().boundingBox()
    await page.mouse.move(a.x, a.y)
    await page.mouse.down()
    await page.mouse.move(a.x + 80, a.y + 30, { steps: 5 })
    await page.mouse.up()
    const after = await symbols(page).first().boundingBox()
    expect(after!.x - before!.x).toBeGreaterThan(60)
    await page.getByRole('button', { name: 'Poništi' }).click()
    const undone = await symbols(page).first().boundingBox()
    expect(Math.abs(undone!.x - before!.x)).toBeLessThan(2)
    // select and delete with the keyboard
    await page.mouse.click(a.x, a.y)
    await page.keyboard.press('Delete')
    await expect(symbols(page)).toHaveCount(1)
    await page.keyboard.press('Control+z')
    await expect(symbols(page)).toHaveCount(2)
  } else {
    await tapAt(page, a)
    await page.getByRole('button', { name: 'Obriši' }).click()
    await expect(symbols(page)).toHaveCount(1)
  }
  expect(errors).toEqual([])
})

test('scratch board: draw an arrow and a zone, add text', async ({ page }) => {
  test.skip(isMobile(page), 'drawing by drag is checked with the mouse; touch drawing on real devices')
  await openScratch(page)
  const from = await canvasPoint(page, 0.3, 0.6)
  const to = await canvasPoint(page, 0.5, 0.4)

  await page.getByRole('toolbar').getByRole('button', { name: 'Strelica', exact: true }).click()
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 6 })
  await page.mouse.up()
  await expect(page.locator('[data-kind="line"]')).toHaveCount(1)
  await expect(page.getByRole('checkbox', { name: 'Strelica na kraju' })).toBeChecked()

  await page.getByRole('toolbar').getByRole('button', { name: 'Pravougaona zona' }).click()
  await page.mouse.move(to.x + 40, to.y)
  await page.mouse.down()
  await page.mouse.move(to.x + 140, to.y + 80, { steps: 4 })
  await page.mouse.up()
  await expect(page.locator('[data-kind="zone"]')).toHaveCount(1)

  await page.getByRole('toolbar').getByRole('button', { name: 'Tekst', exact: true }).click()
  const p = await canvasPoint(page, 0.2, 0.2)
  await page.mouse.click(p.x, p.y)
  const textbox = page.getByRole('complementary', { name: 'Svojstva' }).getByRole('textbox', { name: 'Tekst' })
  await expect(textbox).toBeFocused()
  await textbox.fill('Presing')
  await expect(page.locator('[data-kind="text"]')).toHaveText('Presing')
})

test('scratch board: simple mode hides advanced tools', async ({ page }) => {
  await openScratch(page)
  const toolbar = page.getByRole('toolbar')
  if (isMobile(page)) {
    await page.getByRole('button', { name: 'Akcije' }).click()
    await page.getByRole('menuitem', { name: /Režim/ }).click()
  } else await page.getByRole('button', { name: 'Jednostavno' }).click()
  await expect(toolbar.getByRole('button', { name: 'Strelica', exact: true })).toBeVisible()
  await expect(toolbar.getByRole('button', { name: 'Pravougaona zona' })).toHaveCount(0)
})
