import { test, expect } from '@playwright/test'

// The three modalities are the product's spine: a break in any of them is a
// release blocker. The exam got here after a QA pass reported it as broken when
// the briefing dialog was simply waiting for confirmation.

test('práctica arranca, pregunta y cuenta la respuesta', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Prepara tu test')

  await page.locator('button[data-action=start]').click()
  await expect(page.locator('#screen-quiz')).toBeVisible()
  await expect(page.locator('#screen-quiz')).toContainText('Pregunta 1 / 10')
  await expect(page.locator('#screen-quiz')).toContainText('0 de 10 respondidas')

  await page.locator('#screen-quiz button[role=checkbox]').first().click()
  await expect(page.locator('#screen-quiz')).toContainText('1 de 10 respondidas')
  await expect(page.locator('#screen-quiz button[role=checkbox]').first()).toHaveAttribute('aria-checked', 'true')
})

test('examen pide confirmación, avisa que no se eligen temas y arranca con reloj', async ({ page }) => {
  await page.goto('/')
  await page.locator('button[data-mode=exam]').click()

  const description = page.locator('#mode-description')
  await expect(description).toContainText('30 preguntas')
  await expect(description).toContainText('35 minutos')
  await expect(description).toContainText('No eliges temas')

  await page.locator('button[data-action=start]').click()

  const briefing = page.locator('#exam-briefing')
  await expect(briefing).toBeVisible()
  await expect(briefing).toHaveAttribute('role', 'dialog')
  await expect(briefing).toHaveAttribute('aria-modal', 'true')
  await expect(briefing).toContainText('No eliges temas')
  await expect(briefing).toContainText('35 minutos')

  await page.locator('[data-action=confirm-exam]').click()
  await expect(briefing).toHaveCount(0)
  await expect(page.locator('#screen-quiz')).toBeVisible()
  await expect(page.locator('#screen-quiz')).toContainText('Pregunta 1 / 30')
  await expect(page.locator('#screen-quiz button[data-action=hint]')).toHaveCount(0)
  await expect(page.locator('#screen-quiz')).toContainText(/\d{2}:\d{2}/)
})

test('test a medida abre su configuración', async ({ page }) => {
  await page.goto('/')
  await page.locator('button[data-mode=custom]').click()

  const dialog = page.locator('[role=dialog]')
  await expect(dialog.first()).toBeVisible()
  await expect(dialog.first()).toHaveAttribute('aria-modal', 'true')
})
