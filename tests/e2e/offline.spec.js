import { test, expect } from '@playwright/test'

// The first download fetches the whole catalogue, so this test needs more than
// the default 30 s budget.
test.setTimeout(240_000)

// The offline promise is the whole point of the panel: download once, then
// study with no connection. The test downloads the catalogue, cuts the network
// and opens a page that was never visited before the download.

test('descarga el catálogo y después estudia sin conexión', async ({ page, context }) => {
  await page.goto('/')
  await page.locator('a[href="/#sin-conexion"]:visible').click()
  const dialog = page.locator('#offline-dialog')
  await expect(dialog).toBeVisible()

  await page.locator('[data-action=offline-download]').click()
  await expect(dialog).toContainText('Listo sin conexión', { timeout: 180_000 })

  await context.setOffline(true)

  await page.goto('/temas/preguntas/17-los-arbitros/')
  await expect(page.locator('h1')).toContainText('árbitros')

  await page.goto('/reglas/13/')
  await expect(page.locator('h1')).toContainText('Regla 13')

  await page.goto('/')
  await page.locator('button[data-action=start]').click()
  await expect(page.locator('#screen-quiz')).toBeVisible()
  await expect(page.locator('#screen-quiz')).toContainText('Pregunta 1')

  await context.setOffline(false)
})
