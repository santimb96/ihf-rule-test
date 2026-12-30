import { test, expect } from '@playwright/test'

// Las referencias de reglas de la revisión por pregunta abren SIEMPRE el PDF
// oficial: en escritorio, el visor in-app; en dispositivos táctiles, el visor
// nativo del navegador (iOS no permite scrollear un PDF dentro de un iframe).
test('la revisión por pregunta abre siempre el PDF oficial, nunca /reglas', async ({ page }) => {
  await page.goto('/')
  await page.locator('button[data-action=start]').click()
  await expect(page.locator('#screen-quiz')).toBeVisible()

  for (let index = 0; index < 10; index += 1) {
    await page.locator('#screen-quiz [data-action=next]').click()
  }
  await page.getByRole('button', { name: 'Terminar igualmente' }).click()
  await expect(page.locator('#screen-results')).toBeVisible()

  const touch = await page.evaluate(() => matchMedia('(pointer: coarse)').matches)
  const reference = page.locator('#screen-results .review-card a[href^="documents/reglamento.pdf"]').first()
  await expect(reference).toBeVisible()
  await expect(reference).toHaveAttribute('href', /documents\/reglamento\.pdf#page=\d+/)

  if (touch) {
    await reference.click()
    // No modal: on touch devices the interceptor must leave the click untouched
    // so the browser opens the PDF in its native viewer (scrollable on iOS).
    await expect(page.locator('#pdf-dialog')).toHaveCount(0)
    const intercepted = await page.evaluate(() => {
      const link = document.createElement('a')
      link.href = 'documents/reglamento.pdf#page=5'
      document.body.appendChild(link)
      const event = new MouseEvent('click', { bubbles: true, cancelable: true })
      link.dispatchEvent(event)
      link.remove()
      return event.defaultPrevented
    })
    expect(intercepted).toBe(false)
  } else {
    await reference.click()
    const dialog = page.locator('#pdf-dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog.locator('iframe')).toHaveAttribute('src', /documents\/reglamento\.pdf#page=\d+/)
  }
})
