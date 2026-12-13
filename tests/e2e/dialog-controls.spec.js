import { test, expect } from '@playwright/test'

// The header controls of every dialog share one close affordance. These tests
// pin the three properties the shared `.dialog-close` rule exists for: one
// centre line with the rest of the header, the visible surface inside the
// header's padding, and a 44px hit area. They are geometry checks, not
// screenshots, so a CSS regression fails here instead of shipping.

const MIN_EDGE_INSET = 8 // px between the focus ring and the dialog's border

// The dialogs animate in with a scale, so geometry read mid-animation would
// measure the transform instead of the layout. Reduced motion settles it and
// keeps the numbers comparable with the design tokens.
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
})

const readHeader = async (page, { dialog, container, anchor }) => {
  // Two frames after insertion: the pop-in animation may still be at its start
  // transform when the dialog becomes visible, and that scales every box.
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  return page.evaluate(
    ({ dialog, container, anchor }) => {
      const rect = (node) => {
        const r = node.getBoundingClientRect()
        return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height, cy: r.top + r.height / 2 }
      }
      const dialogNode = document.querySelector(dialog)
      const containerNode = document.querySelector(container)
      const close = document.querySelector(dialog + ' .dialog-close')
      const anchorNode = anchor ? document.querySelector(anchor) : null
      if (!dialogNode || !containerNode || !close) return { missing: true }

      const dialogBox = rect(dialogNode)
      const containerBox = rect(containerNode)
      const closeBox = rect(close)
      const closeStyle = getComputedStyle(close)
      const containerStyle = getComputedStyle(containerNode)
      const outlineWidth = parseFloat(closeStyle.outlineWidth) || 0
      const outlineOffset = parseFloat(closeStyle.outlineOffset) || 0
      const contentRight = containerBox.right - (parseFloat(containerStyle.paddingRight) || 0)

      return {
        close: closeBox,
        anchor: anchorNode ? rect(anchorNode) : null,
        containerContentRight: contentRight,
        dialogRight: dialogBox.right,
        // The hover/active disc is painted on the content box (background-clip).
        discRight: closeBox.right - (parseFloat(closeStyle.paddingRight) || 0),
        ringRight: closeBox.right + outlineWidth + outlineOffset,
        closePadding: parseFloat(closeStyle.paddingRight) || 0,
      }
    },
    { dialog, container, anchor },
  )
}

const expectSharedSurface = (data, label) => {
  expect(data.missing, `${label}: no se encontró el cierre`).toBeFalsy()
  expect(data.close.width, `${label}: el objetivo táctil mide ${data.close.width}px`).toBe(44)
  expect(data.close.height, `${label}: el objetivo táctil mide ${data.close.height}px`).toBe(44)
  // The disc must not cross the header's content column.
  expect(
    data.discRight,
    `${label}: el disco del cierre termina en ${data.discRight}px y la columna de contenido en ${data.containerContentRight}px`,
  ).toBeLessThanOrEqual(data.containerContentRight + 1)
  // The focus ring keeps breathing room from the dialog's hard edge.
  expect(
    data.dialogRight - data.ringRight,
    `${label}: el anillo de foco queda a ${(data.dialogRight - data.ringRight).toFixed(1)}px del borde del diálogo`,
  ).toBeGreaterThanOrEqual(MIN_EDGE_INSET)
}

test('el cierre del visor PDF comparte la línea de centros con el título y con "Abrir en pestaña"', async ({ page }) => {
  await page.goto('/')
  await page.locator('a[href*="Reglas%20de%20Juego"]').first().click()
  await expect(page.locator('#pdf-dialog')).toBeVisible()

  const data = await readHeader(page, {
    dialog: '#pdf-dialog',
    container: '#pdf-dialog .dialog-header',
    anchor: '#pdf-title',
  })

  const button = await page.evaluate(() => {
    const r = document.querySelector('#pdf-dialog .dialog-header a').getBoundingClientRect()
    return { cy: r.top + r.height / 2, width: r.width, height: r.height }
  })

  expect(Math.abs(data.close.cy - data.anchor.cy), `cierre ${data.close.cy}px vs título ${data.anchor.cy}px`).toBeLessThanOrEqual(1)
  expect(Math.abs(data.close.cy - button.cy), `cierre ${data.close.cy}px vs botón ${button.cy}px`).toBeLessThanOrEqual(1)
  expect(button.height, 'el botón "Abrir en pestaña" no alcanza el objetivo táctil').toBeGreaterThanOrEqual(44)
  expect(button.width, 'el botón "Abrir en pestaña" no alcanza el objetivo táctil').toBeGreaterThanOrEqual(44)
})

test('el cierre del visor PDF deja el disco y el anillo dentro del padding', async ({ page }) => {
  await page.goto('/')
  await page.locator('a[href*="Reglas%20de%20Juego"]').first().click()
  await expect(page.locator('#pdf-dialog')).toBeVisible()

  const data = await readHeader(page, {
    dialog: '#pdf-dialog',
    container: '#pdf-dialog .dialog-header',
  })
  expectSharedSurface(data, 'visor PDF')
})

test('el cierre de Estadísticas sigue la misma geometría', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'ihf.stats.v1',
      JSON.stringify({
        v: 1,
        attempts: [
          { at: Date.now(), pct: 80, score: 8, totalAnswers: 10, mode: 'full', size: 10, elapsed: 120, items: [{ q: 'q1', s: 'correct', p: 1, a: 1 }] },
        ],
      }),
    )
  })
  await page.goto('/#estadisticas')
  await expect(page.locator('#stats-dialog')).toBeVisible()

  const data = await readHeader(page, {
    dialog: '#stats-dialog',
    container: '#stats-dialog .dialog-header',
  })
  expectSharedSurface(data, 'estadísticas')
})

test('el cierre de Test a medida y de Sin conexión sigue la misma geometría', async ({ page }) => {
  await page.goto('/')
  await page.locator('button[data-mode=custom]').click()
  await expect(page.locator('#custom-test')).toBeVisible()
  expectSharedSurface(
    await readHeader(page, { dialog: '#custom-test', container: '#custom-test .dialog-header' }),
    'test a medida',
  )
  await page.locator('#custom-test .dialog-close').click()

  await page.goto('/#sin-conexion')
  await expect(page.locator('#offline-dialog')).toBeVisible()
  // This dialog owns the padding, so the column comes from the dialog itself.
  expectSharedSurface(
    await readHeader(page, { dialog: '#offline-dialog', container: '#offline-dialog' }),
    'sin conexión',
  )
})
