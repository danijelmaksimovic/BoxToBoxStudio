import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

/** WCAG 2.1 A/AA checks (contrast, names of buttons and fields, ARIA) on every page, light and dark. */
const PAGES = ['/', '/legends', '/board', '/exercises', '/sessions', '/settings', '/more', '/board/scratch', '/exercises/scratch', '/login']

for (const theme of ['light', 'dark'] as const) {
  test(`accessibility (${theme} theme)`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem('btb.theme', t), theme)
    const found: string[] = []
    for (const path of PAGES) {
      await page.goto(path)
      await expect(page.locator('main, [data-testid="board-canvas"]').first()).toBeVisible()
      const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
      for (const v of [...result.violations, ...result.incomplete.filter((i) => i.id !== 'color-contrast' || i.nodes.some((n) => !/too short/.test(n.any[0]?.message ?? '')))])
        found.push(`${path}: ${v.id} – ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
    }
    expect(found).toEqual([])
  })
}
