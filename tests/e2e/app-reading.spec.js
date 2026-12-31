import { test, expect } from '@playwright/test'

// El tamaño de texto tiene una única entrada: el engranaje del nav. Estas
// specs abren el modal de preferencias y comprueban que la elección llega a
// las pantallas del test.

const setSize = async (page, label) => {
  await page.locator('#settings-toggle').click()
  const dialog = page.locator('#settings-dialog')
  await dialog.getByRole('button', { name: label }).click()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
}

test('el tamaño elegido en preferencias escala la pregunta del test', async ({ page }) => {
  await page.goto('/')
  await page.locator('button[data-action=start]').click()
  await expect(page.locator('#screen-quiz')).toBeVisible()

  const heading = page.locator('#quiz-question')
  const before = await heading.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))

  await setSize(page, 'Texto más grande')
  await expect(page.locator('html')).toHaveAttribute('data-reading', 'lg')

  const after = await heading.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
  expect(after).toBeGreaterThan(before)

  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-reading', 'lg')
})

test('la revisión de resultados hereda el tamaño de preferencias', async ({ page }) => {
  await page.goto('/')
  await page.locator('button[data-action=start]').click()
  await expect(page.locator('#screen-quiz')).toBeVisible()

  for (let index = 0; index < 9; index += 1) {
    await page.locator('#screen-quiz [data-action=next]').click()
  }
  await page.locator('#screen-quiz [data-action=next]').click()
  await page.getByRole('button', { name: 'Terminar igualmente' }).click()
  await expect(page.locator('#screen-results')).toBeVisible()

  await setSize(page, 'Texto más grande')

  const prompt = page.locator('#screen-results .review-card .question-prompt').first()
  await expect(prompt).toBeVisible()
  const size = await prompt.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
  expect(size).toBeGreaterThan(15)
})

test('ninguna pantalla lleva su propio control de tamaño', async ({ page }) => {
  await page.goto('/')
  await page.locator('button[data-action=start]').click()
  await expect(page.locator('#screen-quiz')).toBeVisible()

  await expect(page.locator('#screen-quiz .reading-island')).toHaveCount(0)
  await expect(page.locator('#screen-quiz [data-reading-control]')).toHaveCount(0)

  for (let index = 0; index < 9; index += 1) {
    await page.locator('#screen-quiz [data-action=next]').click()
  }
  await page.locator('#screen-quiz [data-action=next]').click()
  await page.getByRole('button', { name: 'Terminar igualmente' }).click()
  await expect(page.locator('#screen-results')).toBeVisible()

  await expect(page.locator('#screen-results .reading-island')).toHaveCount(0)
  await expect(page.locator('#screen-results [data-reading-control]')).toHaveCount(0)
})
