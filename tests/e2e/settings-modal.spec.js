import { test, expect } from '@playwright/test'

// El engranaje del nav es el único punto de entrada de las preferencias:
// abre un modal con el tema y el tamaño de texto, en la app y en las páginas
// generadas por igual.
test('el engranaje del nav abre el modal de preferencias en la app', async ({ page }) => {
  await page.goto('/')
  const gear = page.locator('#settings-toggle')
  await expect(gear).toBeVisible()
  await expect(gear).toHaveAttribute('aria-haspopup', 'dialog')
  await gear.click()

  const dialog = page.locator('#settings-dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('#settings-title')).toHaveText('Preferencias')

  await dialog.getByRole('button', { name: 'Oscuro' }).click()
  await expect
    .poll(() => page.evaluate(() => document.documentElement.classList.contains('dark')))
    .toBe(true)

  await dialog.getByRole('button', { name: 'Texto más grande' }).click()
  await expect
    .poll(() => page.evaluate(() => document.documentElement.getAttribute('data-reading')))
    .toBe('lg')

  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
})

test('el engranaje del nav abre el modal de preferencias en una página generada', async ({ page }) => {
  await page.goto('/reglas/')
  const gear = page.locator('#settings-toggle')
  await expect(gear).toBeVisible()
  await gear.click()

  const dialog = page.locator('[role="dialog"][aria-labelledby="settings-title"]')
  await expect(dialog).toBeVisible()

  await dialog.getByRole('button', { name: 'Claro' }).click()
  await expect
    .poll(() => page.evaluate(() => document.documentElement.classList.contains('dark')))
    .toBe(false)

  await dialog.getByRole('button', { name: 'Texto más pequeño' }).click()
  await expect
    .poll(() => page.evaluate(() => document.documentElement.getAttribute('data-reading')))
    .toBe('sm')

  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
})
