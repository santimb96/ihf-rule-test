/**
 * How the generated pages are presented, where Lighthouse caught two defects:
 * a paragraph reference that was too light to read (WCAG AA asks 4.5:1) and a
 * text swap that moved the page once the variable font arrived.
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildPages } from '../seo/pages.mjs'

const readDataset = (file, key) => {
  const sandbox = {}
  new Function('globalThis', readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'))(sandbox)
  return sandbox[key]
}

const data = readDataset('data/questions.js', 'IHF_DATA')
const rules = readDataset('data/rules.js', 'IHF_RULES')
const site = 'https://catalogoihf.netlify.app'

const shell = {
  head: '  <link rel="stylesheet" href="/assets/test.css">',
  header: '<header><a href="/">Catálogo IHF</a></header>',
  footer: '<footer>Proyecto independiente</footer>',
  ogImage: `${site}/assets/og-image.png`,
}

const built = buildPages({ data, rules, site, shell })

// Tailwind's slate scale, the only tones the rule and clarification indexes use.
const SLATE = { 300: '#cbd5e1', 400: '#94a3b8', 500: '#64748b', 600: '#475569', 700: '#334155' }

const channel = (value) => {
  const c = value / 255
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

const luminance = (hex) => {
  const [r, g, b] = hex.replace('#', '').match(/../g).map((pair) => channel(parseInt(pair, 16)))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

const contrastOnWhite = (hex) => (1.05) / (luminance(hex) + 0.05)

const markerOf = (html) =>
  html.match(/<span class="font-mono text-xs font-semibold tabular-nums leading-7 ([^"]+)">[^<]*<\/span>/)

test('the paragraph reference is readable on white', () => {
  const page = built.pages.find((candidate) => candidate.route === '/reglas/7/')
  const marker = markerOf(page.html)
  assert.ok(marker, 'the rule index marks each paragraph')

  const light = marker[1].match(/\btext-slate-(\d+)\b/)
  assert.ok(light, `the marker carries a slate tone: ${marker[1]}`)

  const ratio = contrastOnWhite(SLATE[light[1]])
  assert.ok(ratio >= 4.5, `text-slate-${light[1]} on white is ${ratio.toFixed(2)}:1, below AA 4.5:1`)
})

test('no page inverts the light and dark tones of the index marker', () => {
  for (const page of built.pages) {
    assert.ok(
      !page.html.includes('text-slate-400 dark:text-slate-500'),
      `${page.route}: the light tone is lighter than the dark one`,
    )
  }
})

test('the fonts never swap after first paint', () => {
  const css = readFileSync(new URL('../styles/fonts.css', import.meta.url), 'utf8')
  const faces = [...css.matchAll(/@font-face\s*\{([\s\S]*?)\}/g)].map((match) => match[1])

  assert.equal(faces.length, 2, 'two self-hosted faces')
  for (const face of faces) {
    const family = face.match(/font-family:\s*'([^']+)'/)?.[1]
    assert.equal(
      face.match(/font-display:\s*(\w+)/)?.[1],
      'optional',
      `${family}: a swapped font moves the page when it arrives late`,
    )
  }
  assert.ok(!/font-display:\s*swap/.test(css), 'no face re-enables the late swap')
})
