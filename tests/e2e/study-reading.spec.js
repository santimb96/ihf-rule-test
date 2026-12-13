import { test, expect } from '@playwright/test'

// The reading-size control is the one piece of the study pages that needs a
// browser to prove itself: the markup test can see the buttons, only the
// computed style shows the official prose actually growing.

const proseSize = (page) =>
  page.locator('.study-prose').first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize))

test('el tamaño de lectura escala el texto y recuerda la elección', async ({ page }) => {
  await page.goto('/reglas/7/')

  const before = await proseSize(page)
  await page.getByRole('button', { name: 'Texto más grande' }).click()

  const after = await proseSize(page)
  expect(after).toBeGreaterThan(before)
  await expect(page.locator('html')).toHaveAttribute('data-reading', 'lg')
  await expect(page.getByRole('button', { name: 'Texto más grande' })).toHaveAttribute('aria-pressed', 'true')

  await page.reload()
  expect(await proseSize(page)).toBe(after)
  await expect(page.getByRole('button', { name: 'Texto más grande' })).toHaveAttribute('aria-pressed', 'true')
})

test('el control no aparece en las páginas sin reglamento', async ({ page }) => {
  await page.goto('/reglas/')
  await expect(page.locator('[data-reading-control]')).toHaveCount(0)
  await expect(page.getByText('Tamaño del texto')).toHaveCount(0)
})
