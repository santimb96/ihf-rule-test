import { test, expect } from '@playwright/test'

test('los buscadores de estudio borran la consulta con su propia X', async ({ page }) => {
  await page.goto('/reglas/')
  const input = page.locator('#buscar-reglas')
  const clear = page.locator('[data-search-clear]')
  const results = page.locator('[data-search-results]')

  await expect(input).toBeVisible()
  await expect(clear).toBeHidden()
  await input.fill('saque')
  await expect(clear).toBeVisible()
  await expect(results.locator('a').first()).toBeVisible()

  await clear.click()
  await expect(input).toHaveValue('')
  await expect(clear).toBeHidden()
  await expect(results).toBeEmpty()
  await expect(input).toBeFocused()
})

test('el buscador del test a medida también borra la consulta con su X', async ({ page }) => {
  await page.goto('/')
  await page.locator('[data-mode="custom"]').click()

  const input = page.locator('#custom-test [data-action="search"]')
  const clear = page.locator('#custom-test [data-action="clear-search"]')
  await expect(input).toBeVisible()
  await expect(clear).toBeHidden()
  await input.fill('portero')
  await expect(clear).toBeVisible()

  await clear.click()
  await expect(input).toHaveValue('')
  await expect(clear).toBeHidden()
  await expect(input).toBeFocused()
})
