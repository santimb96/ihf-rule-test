import { test, expect } from '@playwright/test'

// El tamaño de texto se elige en el modal de preferencias del nav; estas specs
// comprueban que la elección llegue a la página generada y sobreviva a un reload.

const proseSize = (page) =>
  page.locator('.study-prose').first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize))

const setSize = async (page, label) => {
  await page.locator('#settings-toggle').click()
  const dialog = page.locator('[role="dialog"][aria-labelledby="settings-title"]')
  await dialog.getByRole('button', { name: label }).click()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
}

test('el tamaño de lectura escala el texto y recuerda la elección', async ({ page }) => {
  await page.goto('/reglas/7/')

  const before = await proseSize(page)
  await setSize(page, 'Texto más grande')

  const after = await proseSize(page)
  expect(after).toBeGreaterThan(before)
  await expect(page.locator('html')).toHaveAttribute('data-reading', 'lg')

  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-reading', 'lg')
  expect(await proseSize(page)).toBe(after)
})

test('el tamaño de lectura escala también las preguntas', async ({ page }) => {
  await page.goto('/temas/preguntas/5-el-portero/')

  const questionSize = () =>
    page.locator('.question-prompt').first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
  const optionSize = () =>
    page.locator('.question-option').first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize))

  const promptBefore = await questionSize()
  const optionBefore = await optionSize()

  await setSize(page, 'Texto más grande')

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

test('ninguna página lleva su propio control de tamaño', async ({ page }) => {
  for (const route of ['/reglas/7/', '/temas/preguntas/5-el-portero/', '/reglas/']) {
    await page.goto(route)
    await expect(page.locator('.reading-island')).toHaveCount(0)
    await expect(page.locator('[data-reading-control]')).toHaveCount(0)
    await expect(page.getByRole('group', { name: 'Tamaño del texto' })).toHaveCount(0)
  }
})
