/**
 * How the generated pages are presented, where Lighthouse caught two defects:
 * a paragraph reference that was too light to read (WCAG AA asks 4.5:1) and a
 * text swap that moved the page once the variable font arrived.
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildPages, slugify } from '../seo/pages.mjs'

const readDataset = (file, key) => {
  const sandbox = {}
  new Function('globalThis', readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'))(sandbox)
  return sandbox[key]
}

const data = readDataset('data/questions.js', 'IHF_DATA')
const rules = readDataset('data/rules.js', 'IHF_RULES')
const site = 'https://reglasbalonmano.com'

const shell = {
  head: '  <link rel="stylesheet" href="/assets/test.css">',
  header: '<header><a href="/">Reglas de balonmano</a></header>',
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

// --- reading size --------------------------------------------------------
// The control scales the official prose. It must ship only on the pages that
// carry that prose, start on the shipped size, and never touch the typeface or
// the measure (the CSS hook lives in styles/styles.css).

test('the reading-size control ships only where the official prose lives', () => {
  for (const route of ['/reglas/7/', '/aclaraciones/']) {
    const page = built.pages.find((candidate) => candidate.route === route)
    assert.ok(page, route)
    assert.match(page.html, /aria-labelledby="reading-size-label"[^>]*data-reading-control/)
    assert.match(page.html, /data-reading-set="sm" aria-pressed="false"/)
    assert.match(page.html, /data-reading-set="md" aria-pressed="true"/)
    assert.match(page.html, /data-reading-set="lg" aria-pressed="false"/)
    assert.match(page.html, />Tamaño del texto<\/span>/)
  }

  for (const page of built.pages) {
    const isProse = /^\/reglas\/\d+\/$/.test(page.route) || page.route === '/aclaraciones/'
    if (isProse) continue
    assert.ok(
      !page.html.includes('>Tamaño del texto</span>'),
      `${page.route}: no official prose to scale`,
    )
  }
})

test('the reading size scales prose through a CSS hook, not a new typeface', () => {
  const page = built.pages.find((candidate) => candidate.route === '/reglas/7/')
  assert.match(page.html, /class="[^"]*study-prose[^"]*"/)

  const css = readFileSync(new URL('../styles/styles.css', import.meta.url), 'utf8')
  assert.match(css, /\.study-page \.study-prose\s*\{[^}]*font-size:\s*var\(--study-reading-size\)/)
  assert.match(css, /html\.study-page\[data-reading='lg'\]\s*\{[^}]*--study-reading-size/)
  assert.ok(!/study-prose[^}]*font-family/.test(css), 'the reading size never swaps the face')
})

// --- source links ---------------------------------------------------------

test('each paragraph names its source once, with a short label', () => {
  const page = built.pages.find((candidate) => candidate.route === '/reglas/7/')

  // The badge is the heading name, not a bare "7:1".
  assert.match(page.html, /aria-label="Párrafo 7:1">7:1<\/a>/)

  // The PDF link keeps a two-word label and moves the meaning to the accessible name.
  const links = [
    ...page.html.matchAll(
      /aria-label="Página (\d+) de las Reglas de Juego \(PDF, se abre en una pestaña nueva\)">Página \1<svg/g,
    ),
  ]
  assert.ok(links.length > 0, 'the short source link ships')
  assert.ok(!page.html.includes('>Página 24 de las Reglas de Juego</a>'), 'the long label is gone')

  // It sits in the article header, before the prose, never after it.
  const article = page.html.slice(page.html.indexOf('id="7-1"'))
  const body = article.indexOf('<div class="mt-3 min-w-0">')
  const link = article.indexOf('Página ')
  assert.ok(body > 0 && link > 0 && link < body, 'the source link leaves the reading flow')
})

test('each clarification names its source next to the heading, before the prose', () => {
  const page = built.pages.find((candidate) => candidate.route === '/aclaraciones/')
  const articles = page.html
    .split('<article class="rounded-md border border-slate-200 bg-white p-4 shadow-card')
    .slice(1)
  assert.ok(articles.length > 0, 'the clarifications page ships articles')

  let withLink = 0
  for (const article of articles) {
    const link = article.indexOf('Página ')
    if (link === -1) continue
    withLink += 1
    assert.match(article, /<div class="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">/)
    assert.ok(article.indexOf('study-prose') > link, 'the source link comes before the prose')
  }
  assert.ok(withLink > 0, 'at least one clarification links its source')

  // The old placement put the link after the body, outside the header row.
  assert.doesNotMatch(page.html, /<\/div>\s*<a[^>]*>Página \d+<svg/)
})

test('the rule index hint stays a scanning cue, not a second copy', () => {
  for (const chapter of [7, 8]) {
    const page = built.pages.find((candidate) => candidate.route === `/reglas/${chapter}/`)
    const keys = Object.keys(rules.paragraphs).filter((key) => Number(key.split(':')[0]) === chapter)
    for (const key of keys) {
      const link = page.html.match(new RegExp(`<a[^>]+href="#${slugify(key)}"[^>]*>([\\s\\S]*?)</a>`))
      assert.ok(link, `${key} entry`)
      const hint = link[1].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(key.length).trim()
      assert.ok(hint.length <= 80, `${key}: hint is ${hint.length} chars, it should read as a cue`)
    }
  }
})

// --- tap targets ---------------------------------------------------------

test('the index and back-to-top controls reach the 44px tap target', () => {
  const page = built.pages.find((candidate) => candidate.route === '/reglas/7/')
  assert.match(
    page.html,
    /<summary class="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3/,
  )

  const topic = built.pages.find(
    (candidate) =>
      candidate.route.startsWith('/temas/') &&
      candidate.route !== '/temas/' &&
      candidate.html.includes('Índice de preguntas'),
  )
  assert.ok(topic, 'a topic page carries the question index')
  assert.match(topic.html, /<summary class="flex min-h-11 cursor-pointer list-none items-center gap-2/)
  assert.match(
    topic.html,
    /class="inline-flex min-h-11 items-center gap-2 rounded text-\[13px\] text-slate-500/,
  )
})
