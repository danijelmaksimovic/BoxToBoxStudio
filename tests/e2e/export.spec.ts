import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

const isMobile = (page: Page) => (page.viewportSize()?.width ?? 1280) < 1024

async function openScratchExercise(page: Page) {
  await page.goto('/exercises/scratch')
  await page.getByRole('textbox', { name: 'Naziv vežbe' }).fill('Rondo – đak, šut, čuvanje')
}

async function menu(page: Page, item: string) {
  await page.getByRole('button', { name: 'Akcije' }).click()
  await page.getByRole('menuitem', { name: item }).click()
}

test('scratch exercise: PDF and PNG files with Serbian names', async ({ page }, testInfo) => {
  // phones get the system share sheet, which cannot be automated; the files are the same
  test.skip(isMobile(page), 'desktop download only')
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await openScratchExercise(page)
  await page.getByLabel('Cilj').fill('Brzo kruženje lopte. Đaci čuvaju posed i šutiraju na gol.')
  // a player, an arrow and a text on the board
  const box = (await page.getByTestId('board-canvas').boundingBox())!
  const at = (fx: number, fy: number) => ({ x: box.x + box.width * fx, y: box.y + box.height * fy })
  await page.getByRole('complementary', { name: 'Simboli' }).getByRole('button', { name: 'Igrač', exact: true }).click()
  await page.mouse.click(at(0.4, 0.5).x, at(0.4, 0.5).y)
  await page.getByRole('complementary', { name: 'Simboli' }).getByRole('button', { name: 'Lopta', exact: true }).click()
  await page.mouse.click(at(0.42, 0.53).x, at(0.42, 0.53).y)
  await page.getByRole('button', { name: 'Prekini' }).click()
  await page.getByRole('toolbar').getByRole('button', { name: 'Isprekidana strelica' }).click()
  await page.mouse.move(at(0.4, 0.5).x, at(0.4, 0.5).y)
  await page.mouse.down()
  await page.mouse.move(at(0.6, 0.3).x, at(0.6, 0.3).y, { steps: 5 })
  await page.mouse.up()
  await page.getByRole('toolbar').getByRole('button', { name: 'Tekst', exact: true }).click()
  await page.mouse.click(at(0.6, 0.6).x, at(0.6, 0.6).y)
  await page.getByRole('tabpanel').getByRole('textbox', { name: 'Tekst' }).fill('Šut – đak')
  await page.keyboard.press('Escape')

  const pdfDownload = page.waitForEvent('download')
  await menu(page, 'Preuzmi PDF')
  const pdf = await pdfDownload
  expect(pdf.suggestedFilename()).toBe('vezba-rondo-dak-sut-cuvanje.pdf')
  const pdfPath = testInfo.outputPath('vezba.pdf')
  await pdf.saveAs(pdfPath)
  const bytes = readFileSync(pdfPath)
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-')
  // the Inter font is embedded (Serbian letters), not a standard PDF font
  expect(bytes.toString('latin1')).toContain('FontFile2')

  await menu(page, 'Izvezi sliku (PNG)')
  const dialog = page.getByRole('dialog', { name: 'Izvoz slike (PNG)' })
  await dialog.getByRole('button', { name: 'Providna (samo linije)' }).click()
  const pngDownload = page.waitForEvent('download')
  await dialog.getByRole('button', { name: 'Napravi PNG' }).click()
  const png = await pngDownload
  expect(png.suggestedFilename()).toBe('tabla-rondo-dak-sut-cuvanje.png')
  const pngPath = testInfo.outputPath('tabla.png')
  await png.saveAs(pngPath)
  expect(readFileSync(pngPath).subarray(1, 4).toString()).toBe('PNG')
  expect(errors).toEqual([])
})

test('scratch exercise: print layout without the app around it', async ({ page }) => {
  await openScratchExercise(page)
  await page.evaluate(() => {
    const w = window as unknown as { printed: number }
    w.printed = 0
    window.print = () => {
      w.printed++
    }
  })
  await menu(page, 'Štampaj')
  await expect.poll(() => page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1)
  const print = page.locator('.print-root')
  await expect(print.locator('h1')).toHaveText('Rondo – đak, šut, čuvanje')
  await expect(print.locator('svg')).toHaveCount(1)
  await page.emulateMedia({ media: 'print' })
  await expect(print).toBeVisible()
  await expect(page.getByTestId('board-canvas')).toBeHidden()
})
