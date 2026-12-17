import { test, expect } from '@playwright/test'

test('la isla de lectura escala también la revisión de resultados', async ({ page }) => {
  await page.goto('/')
  await page.locator('button[data-action=start]').click()
  await expect(page.locator('#screen-quiz')).toBeVisible()

  for (let index = 0; index < 9; index += 1) {
    await page.locator('#screen-quiz [data-action=next]').click()
  }
  await page.locator('#screen-quiz [data-action=next]').click()
  await page.getByRole('button', { name: 'Terminar igualmente' }).click()
  await expect(page.locator('#screen-results')).toBeVisible()

  await page.evaluate(() => {
    document.querySelector('#screen-results .review-card').scrollIntoView({ block: 'center' })
  })
  const island = page.locator('#screen-results .reading-island')
  await expect(island).toBeVisible()

  const prompt = page.locator('#screen-results .review-card .question-prompt').first()
  const before = await prompt.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
  await island.getByRole('button', { name: 'Texto más grande' }).click()
  const after = await prompt.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
  expect(after).toBeGreaterThan(before)
})

test('la isla de lectura escala la pregunta del test', async ({ page }) => {
  await page.goto('/')
  await page.locator('button[data-action=start]').click()
  await expect(page.locator('#screen-quiz')).toBeVisible()

  const control = page.locator('#screen-quiz [data-reading-control]')
  await expect(control).toBeVisible()
  await expect(page.locator('#screen-quiz .reading-island')).toBeVisible()

  const heading = page.locator('#quiz-question')
  const before = await heading.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
  await control.getByRole('button', { name: 'Texto más grande' }).click()
  const after = await heading.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))

  expect(after).toBeGreaterThan(before)
  await expect(page.locator('html')).toHaveAttribute('data-reading', 'lg')
  await expect(control.getByRole('button', { name: 'Texto más grande' })).toHaveAttribute('aria-pressed', 'true')
})
