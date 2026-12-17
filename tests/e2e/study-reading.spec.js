import { test, expect } from '@playwright/test'

// The reading-size control is the one piece of the study pages that needs a
// browser to prove itself: the markup test can see the buttons, only the
// computed style shows the official prose actually growing.

const proseSize = (page) =>
  page.locator('.study-prose').first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize))

const island = (page) => page.locator('[data-reading-island]')
const scrollToProse = (page) =>
  page.evaluate(() => {
    document.querySelector('.study-prose').scrollIntoView({ block: 'center' })
  })

test('el tamaño de lectura escala el texto y recuerda la elección', async ({ page }) => {
  await page.goto('/reglas/7/')

  const before = await proseSize(page)
  await expect(island(page)).not.toBeVisible()

  await scrollToProse(page)
  await expect(island(page)).toBeVisible()
  await page.getByRole('button', { name: 'Texto más grande' }).click()

  const after = await proseSize(page)
  expect(after).toBeGreaterThan(before)
  await expect(page.locator('html')).toHaveAttribute('data-reading', 'lg')
  await expect(page.getByRole('button', { name: 'Texto más grande' })).toHaveAttribute('aria-pressed', 'true')

  await page.reload()
  expect(await proseSize(page)).toBe(after)
  await scrollToProse(page)
  await expect(island(page)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Texto más grande' })).toHaveAttribute('aria-pressed', 'true')
})

test('el tamaño de lectura escala también las preguntas', async ({ page }) => {
  await page.goto('/temas/preguntas/5-el-portero/')

  const questionSize = () =>
    page.locator('.question-prompt').first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
  const optionSize = () =>
    page.locator('.question-option').first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize))

  const promptBefore = await questionSize()
  const optionBefore = await optionSize()
  await page.evaluate(() => {
    document.querySelector('.question-prompt').scrollIntoView({ block: 'center' })
  })
  await expect(island(page)).toBeVisible()
  await page.getByRole('button', { name: 'Texto más grande' }).click()

  expect(await questionSize()).toBeGreaterThan(promptBefore)
  expect(await optionSize()).toBeGreaterThan(optionBefore)
})

test('el botón del PDF oficial abre el visor con el documento dentro', async ({ page }) => {
  await page.goto('/temas/preguntas/5-el-portero/')
  await page.getByRole('link', { name: 'Abrir PDF oficial' }).click()

  const dialog = page.locator('#pdf-dialog')
  await expect(dialog).toBeVisible()
  const frame = dialog.locator('iframe')
  await expect(frame).toBeVisible()
  await expect(frame).toHaveAttribute('src', /\/documents\/reglamento\.pdf#page=20/)
  await expect(dialog).toContainText('Reglas de Juego')
  await expect(dialog).toContainText('página 20')

  await dialog.getByRole('button', { name: 'Cerrar' }).click()
  await expect(dialog).toHaveCount(0)
})

test('el control no aparece en las páginas sin reglamento', async ({ page }) => {
  await page.goto('/reglas/')
  await expect(page.locator('[data-reading-control]')).toHaveCount(0)
  await expect(page.locator('[data-reading-island]')).toHaveCount(0)
  await expect(page.getByText('Tamaño del texto')).toHaveCount(0)
})
