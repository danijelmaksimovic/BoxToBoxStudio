import { expect, test, type Page } from '@playwright/test'

const isMobile = (page: Page) => (page.viewportSize()?.width ?? 1280) < 1024

test('scratch exercise: board and form side by side (tabs on phones), live validation', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/exercises')
  await expect(page.getByRole('heading', { level: 1, name: 'Biblioteka vežbi' })).toBeVisible()
  await expect(page.getByText('Potrebna je baza podataka')).toBeVisible()
  await page.getByRole('link', { name: 'Isprobaj vežbu' }).click()
  await expect(page).toHaveURL('/exercises/scratch')
  await expect(page.getByRole('textbox', { name: 'Naziv vežbe' })).toHaveValue('Probna vežba')

  // phones: the board is its own tab; desktop: board and form are visible together
  if (isMobile(page)) {
    await expect(page.getByRole('tab', { name: 'Tabla' })).toHaveAttribute('aria-selected', 'true')
    await page.getByRole('tab', { name: 'Organizacija' }).click()
    // the form covers the board area; the drawing toolbar is hidden
    await expect(page.getByRole('tabpanel')).toBeVisible()
    await expect(page.getByRole('toolbar')).toBeHidden()
  } else {
    await expect(page.getByRole('tab', { name: 'Tabla' })).toHaveCount(0)
    await page.getByRole('tab', { name: 'Organizacija' }).click()
    await expect(page.getByTestId('board-canvas')).toBeVisible()
  }

  await page.getByLabel('Igrača od').fill('10')
  await page.getByLabel('Igrača do').fill('4')
  await expect(page.getByText('Najmanji broj igrača ne može biti veći od najvećeg.')).toBeVisible()
  await page.getByLabel('Igrača do').fill('12')
  await expect(page.getByText('Najmanji broj igrača ne može biti veći od najvećeg.')).toBeHidden()

  await page.getByRole('button', { name: 'Lopte', exact: true }).click()
  await page.getByLabel('Oprema').fill('Visoki čunjevi')
  await page.getByLabel('Oprema').press('Enter')
  await expect(page.getByRole('button', { name: 'Ukloni Lopte' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ukloni Visoki čunjevi' })).toBeVisible()

  await page.getByRole('tab', { name: 'Opis' }).click()
  await page.getByLabel('Kategorija').selectOption({ label: 'Rondo' })
  await page.getByLabel('Cilj').fill('Brza cirkulacija lopte')
  await page.getByRole('tab', { name: 'Organizacija' }).click()
  // values survive switching tabs
  await expect(page.getByLabel('Igrača do')).toHaveValue('12')

  if (isMobile(page)) {
    await page.getByRole('tab', { name: 'Tabla' }).click()
    await expect(page.getByRole('tabpanel')).toHaveCount(0)
    await expect(page.getByRole('toolbar')).toBeVisible()
  }
  expect(errors).toEqual([])
})
