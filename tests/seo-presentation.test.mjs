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
  html.match(/<span class="font-display text-xs font-semibold tabular-nums leading-7 ([^"]+)">[^<]*<\/span>/)

test('generated study pages keep every numeric label in the display face', () => {
  for (const page of built.pages) {
    assert.ok(!page.html.includes('font-mono'), `${page.route}: no monospace labels remain`)
  }
  const topic = built.pages.find((candidate) => candidate.route === '/temas/preguntas/5-el-portero/')
  assert.match(topic.html, /class="font-display text-xs font-semibold tabular-nums text-slate-500[^"]*">5\.1<\/span>/)
  // The hub ordinal is a quiet marker on the title's size, not a display figure:
  // it decorates a row, it does not compete with the heading for attention.
  const hub = built.pages.find((candidate) => candidate.route === '/reglas/')
  assert.match(
    hub.html,
    /class="shrink-0 font-display text-sm font-semibold tabular-nums tracking-tight[^"]*" aria-hidden="true">01<\/span>/,
  )
  for (const page of built.pages) {
    assert.ok(!page.html.includes('w-7 shrink-0 font-display text-lg'), `${page.route}: oversized ordinal`)
  }
})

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
// One entry point: the preferences modal in the nav. The pages themselves carry
// no size control, only the CSS hook and the bootstrap that applies the stored
// choice (the modal lives in styles/styles.css and scripts/settings.js).

test('the generated pages ship no size control of their own', () => {
  for (const page of built.pages) {
    assert.ok(!page.html.includes('reading-island'), `${page.route}: no reading island`)
    assert.ok(!page.html.includes('data-reading-control'), `${page.route}: no in-page control`)
    assert.ok(
      !page.html.includes('>Tamaño del texto</span>'),
      `${page.route}: the size lives in the modal`,
    )

    const hero = page.html.match(/<header[^>]*bg-gradient-to-br[\s\S]*?<\/header>/)?.[0] || ''
    if (hero) assert.ok(!hero.includes('data-reading'), `${page.route}: the hero carries no controls`)
  }
})

test('the stored size still applies before the first paint', () => {
  for (const route of ['/reglas/7/', '/aclaraciones/', '/temas/preguntas/5-el-portero/']) {
    const page = built.pages.find((candidate) => candidate.route === route)
    assert.ok(page, route)
    assert.match(page.html, /localStorage\.getItem\('study-text-size'\)/)
    // the nav gear opens the modal that owns the choice
    assert.match(page.html, /getElementById\('settings-toggle'\)/)
    assert.match(page.html, /var SIZE_KEY = 'study-text-size'/)
    assert.match(page.html, /data-reading-set=/)
  }
})

test('rule cards and rule pages name the rule topic', () => {
  const plain = (html) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
  const hub = built.pages.find((candidate) => candidate.route === '/reglas/')

  for (const topic of data.topics.filter((candidate) => /^\d+$/.test(candidate.id))) {
    const chapter = Number(topic.id)
    const hasParagraphs = Object.keys(rules.paragraphs).some(
      (key) => Number(key.split(':')[0]) === chapter,
    )
    if (!hasParagraphs) continue
    const title = `Regla ${chapter}: ${topic.label}`

    const card = hub.html.match(
      new RegExp(`<a[^>]+href="/reglas/${chapter}/"[^>]*>([\\s\\S]*?)</a>`),
    )
    assert.ok(card, `hub card for regla ${chapter}`)
    // The card shows the number once, as an ordinal the reader sees; the full
    // "Regla N:" name is carried for assistive technology.
    assert.ok(
      plain(card[1]).includes(title),
      `/reglas/ card ${chapter} should read "${title}"`,
    )
    assert.ok(
      card[1].includes(`<span class="sr-only">Regla ${chapter}: </span>`),
      `/reglas/ card ${chapter} should carry "Regla ${chapter}:" for screen readers`,
    )

    const page = built.pages.find((candidate) => candidate.route === `/reglas/${chapter}/`)
    const heading = page.html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1]
    assert.ok(heading, `reglas/${chapter}: h1`)
    assert.ok(
      plain(heading).includes(title),
      `reglas/${chapter} heading should read "${title}"`,
    )
  }
})

test('every study header drops the gold accent and the check pill', () => {
  for (const page of built.pages) {
    assert.ok(!page.html.includes('text-accent-300'), `${page.route}: gold accent`)
    assert.ok(!page.html.includes('m5 13 4 4L19 7'), `${page.route}: check pill icon`)
    const hero = page.html.match(/<header[^>]*bg-gradient-to-br[\s\S]*?<\/header>/)?.[0]
    if (!hero) continue
    assert.ok(!hero.includes('rounded-full border border-white/25'), `${page.route}: header pill`)
    assert.ok(!hero.includes('Texto oficial párrafo a párrafo'), `${page.route}: official-text pill`)
  }
})

test('question cards keep a visible answer column without dead space', () => {
  const page = built.pages.find((candidate) => candidate.route === '/temas/preguntas/5-el-portero/')
  const question = data.questions.find((candidate) => candidate.topic === '5')
  const start = page.html.indexOf(`id="pregunta-${slugify(question.id)}"`)
  assert.ok(start > -1, 'question anchor')
  const end = page.html.indexOf('</article>', start)
  const card = page.html.slice(start, end)

  assert.match(card, /md:grid-cols-\[minmax\(0,1fr\)_12rem\]/, 'answer column on desktop')
  assert.ok(card.includes('question-prompt'), 'question statement uses the scalable prompt hook')
  assert.ok(card.includes('question-option'), 'options use the scalable option hook')
  assert.ok(!card.includes('md:border-l'), 'no divider bar beside the answer')
  assert.ok(!card.includes('bg-slate-50/60'), 'options are not boxed rows')
  assert.match(card, /<dt[^>]*>Respuesta correcta<\/dt>/)
  assert.match(
    card,
    new RegExp(`<dd[^>]*text-2xl[^>]*>${question.answer.join(', ')}</dd>`),
    'the answer letter is large enough to read at a glance',
  )

  const firstRef = question.rules.split(',')[0].trim()
  assert.match(
    card,
    new RegExp(`<a[^>]+aria-label="Regla ${firstRef}"[^>]*>${firstRef}</a>`),
    'rule references stay inline links with their full accessible name',
  )
  assert.ok(!card.includes('rounded border border-slate-200 bg-slate-50'), 'no chip boxes')
})

test('topic pages add the official PDF button that opens the shared viewer', () => {
  const page = built.pages.find((candidate) => candidate.route === '/temas/preguntas/5-el-portero/')
  assert.match(
    page.html,
    /<a[^>]+href="\/documents\/reglamento\.pdf#page=20"[^>]*data-pdf-viewer[^>]*>Abrir PDF oficial<\/a>/,
  )
  assert.ok(page.html.includes('aria-haspopup="dialog"'))
  assert.match(page.html, /id = 'pdf-dialog'|id="pdf-dialog"/, 'the shared viewer is available')
  assert.match(page.html, /createElement\('iframe'\)/, 'the viewer renders the PDF itself')
})

test('the desktop index sits to the left of the prose', () => {
  for (const [route, cols] of [
    ['/reglas/7/', '14rem'],
    ['/aclaraciones/', '15rem'],
  ]) {
    const page = built.pages.find((candidate) => candidate.route === route)
    assert.ok(page, route)
    assert.match(
      page.html,
      new RegExp(
        `lg:grid-cols-\\[${cols}_minmax\\(0,1fr\\)\\] lg:gap-16">\\s*<aside class="hidden lg:block">`,
      ),
      `${route}: the aside opens the grid on the left`,
    )
    assert.ok(
      !page.html.includes(`lg:grid-cols-[minmax(0,1fr)_${cols}]`),
      `${route}: the right-hand index is gone`,
    )
  }
})

test('the reading size scales prose through a CSS hook, not a new typeface', () => {
  const page = built.pages.find((candidate) => candidate.route === '/reglas/7/')
  assert.match(page.html, /class="[^"]*study-prose[^"]*"/)

  const css = readFileSync(new URL('../styles/styles.css', import.meta.url), 'utf8')
  assert.match(css, /\.study-page \.study-prose\s*\{[^}]*font-size:\s*var\(--study-reading-size\)/)
  assert.match(css, /html\[data-reading='lg'\]\s*\{[^}]*--study-reading-size/)
  assert.match(css, /\.question-prompt\s*\{[^}]*calc\(var\(--study-reading-size\)/)
  assert.match(css, /\.question-option\s*\{[^}]*font-size:\s*var\(--study-reading-size\)/)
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
