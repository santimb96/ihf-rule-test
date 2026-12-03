import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildPages, clarificationEntries, slugify } from '../seo/pages.mjs'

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

const normalize = (text) =>
  text
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:)\]])/g, '$1')
    .replace(/([([])\s+/g, '$1')
    .trim()

const textOf = (html) =>
  normalize(
    html
      .replace(/<[^>]*>/g, ' ')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&'),
  )

test('one page per topic, rule chapter and clarification set', () => {
  const topics = built.pages.filter((page) => page.route.startsWith('/temas/') && page.route !== '/temas/')
  const chapters = built.pages.filter((page) => page.route.startsWith('/reglas/') && page.route !== '/reglas/')
  assert.equal(topics.length, data.topics.length)
  assert.ok(chapters.length >= 18)
  assert.ok(built.pages.some((page) => page.route === '/temas/'))
  assert.ok(built.pages.some((page) => page.route === '/reglas/'))
  assert.ok(built.pages.some((page) => page.route === '/aclaraciones/'))
})

test('routes are unique, directory-style and slugged', () => {
  const routes = built.pages.map((page) => page.route)
  assert.equal(new Set(routes).size, routes.length)
  for (const route of routes) {
    assert.match(route, /^\/(temas|reglas|aclaraciones)\/([a-z0-9-]+\/)?$/, route)
  }
})

test('every page has one h1, a unique canonical and bounded metadata', () => {
  const canonicals = new Set()
  for (const page of built.pages) {
    assert.equal((page.html.match(/<h1/g) || []).length, 1, `${page.route}: h1 count`)
    const canonical = page.html.match(/<link rel="canonical" href="([^"]+)">/)?.[1]
    assert.ok(canonical, `${page.route}: canonical`)
    assert.ok(canonical.startsWith(site), `${page.route}: canonical origin`)
    assert.ok(!canonicals.has(canonical), `${page.route}: duplicate canonical`)
    canonicals.add(canonical)

    const title = page.html.match(/<title>([^<]+)<\/title>/)?.[1] || ''
    assert.ok(title.length <= 60, `${page.route}: title is ${title.length} chars`)
    const description = page.html.match(/<meta name="description" content="([^"]+)">/)?.[1] || ''
    assert.ok(description.length <= 160, `${page.route}: description is ${description.length} chars`)
    assert.ok(!page.html.includes('undefined'), `${page.route}: undefined leaked`)
  }
})

test('topic pages carry the catalogue questions verbatim', () => {
  for (const topic of data.topics) {
    const route = `/temas/${slugify(`${topic.id} ${topic.label}`)}/`
    const page = built.pages.find((candidate) => candidate.route === route)
    assert.ok(page, route)

    const questions = data.questions.filter((question) => question.topic === topic.id)
    assert.ok(page.html.includes(`${questions.length} preguntas del catálogo oficial IHF`), `${route}: count`)

    for (const question of questions) {
      assert.ok(page.html.includes(question.text.replace(/&/g, '&amp;').replace(/</g, '&lt;')), `${route}: ${question.id}`)
    }

    // Answers live on the page; full rule paragraphs stay on the rule pages.
    const first = questions[0]
    assert.ok(page.html.includes('>Respuesta correcta</dt>'), `${route}: answer label`)
    assert.ok(
      page.html.includes(`>${first.answer.join(', ')}</dd>`),
      `${route}: answer`,
    )
  }
})

test('rule pages carry the official paragraphs verbatim', () => {
  for (const [key, block] of Object.entries(rules.paragraphs)) {
    const chapter = Number(key.split(':')[0])
    const page = built.pages.find((candidate) => candidate.route === `/reglas/${chapter}/`)
    assert.ok(page, `reglas/${chapter}`)
    const body = block.text.startsWith(key) ? block.text.slice(key.length).trimStart() : block.text
    assert.ok(textOf(page.html).includes(normalize(body)), `reglas/${chapter}: ${key}`)
    assert.ok(page.html.includes(`>${key}</a>`), `reglas/${chapter}: ${key} reference`)
  }
})

test('inlined enumerations become a lettered list without changing the words', () => {
  const cited = {
    meta: { generated: '2026-01-01', questionCount: 0 },
    topics: [{ id: '4', label: 'El equipo', rulesPage: 15 }],
    questions: [],
  }
  const enumerating = {
    meta: { generated: '2026-01-01', source: 'Reglas de Juego IHF - Septiembre 2025' },
    paragraphs: {
      '4:1': {
        page: 15,
        text: '4:1 Se sanciona cuando: a. el equipo comete una infracción (4:2); b. el jugador protesta (4:3); c. el oficial entra en la pista.',
      },
      '4:2': { page: 15, text: '4:2 Primera infracción.' },
      '4:3': { page: 16, text: '4:3 Segunda infracción.' },
    },
    aclaraciones: {},
    directrices: {},
  }
  const page = buildPages({ data: cited, rules: enumerating, site, shell }).pages.find(
    (candidate) => candidate.route === '/reglas/4/',
  )
  assert.ok(page.html.includes('<ul class="mt-4 max-w-[70ch] space-y-2.5'))
  assert.equal((page.html.match(/<li class="grid grid-cols-\[1\.25rem_minmax\(0,1fr\)\]/g) || []).length, 3)
  assert.ok(
    textOf(page.html).includes(
      'Se sanciona cuando: a. el equipo comete una infracción (4:2); b. el jugador protesta (4:3); c. el oficial entra en la pista.',
    ),
  )
})

test('rule cross references link to their paragraph, scores do not', () => {
  const cited = {
    meta: { generated: '2026-01-01', questionCount: 0 },
    topics: [{ id: '4', label: 'El equipo', rulesPage: 15 }],
    questions: [],
  }
  const citing = {
    meta: { generated: '2026-01-01', source: 'Reglas de Juego IHF - Septiembre 2025' },
    paragraphs: {
      '4:1': { page: 15, text: '4:1 Un equipo consta de 14 jugadores (ver 4:2 y 4:3).' },
      '4:2': { page: 15, text: '4:2 Se permite un máximo de 7 jugadores (ver 20:19).' },
    },
    aclaraciones: {},
    directrices: {},
  }
  const citingBuilt = buildPages({ data: cited, rules: citing, site, shell })
  const page = citingBuilt.pages.find((candidate) => candidate.route === '/reglas/4/')
  assert.ok(page.html.includes('href="/reglas/4/#4-2"'))
  assert.ok(textOf(page.html).includes('(ver 4:2 y 4:3)'), 'unresolvable references stay as text')
  assert.ok(!page.html.includes('href="/reglas/20/#20-19"'), 'a score must not become a rule link')
})

test('clarifications page dedupes repeated and covered entries', () => {
  const page = built.pages.find((candidate) => candidate.route === '/aclaraciones/')
  const text = textOf(page.html)
  const entries = clarificationEntries(rules)

  for (const entry of entries) {
    const { block } = entry
    const body = block.text.startsWith(block.title) ? block.text.slice(block.title.length).trimStart() : block.text
    assert.ok(text.includes(normalize(body)), `missing clarification ${entry.key}`)
  }

  const anchors = [...page.html.matchAll(/id="aclaracion-([a-z0-9]+)"/g)].map((match) => match[1])
  const headings = entries.filter((entry) => !entry.fragment)
  assert.deepEqual(new Set(anchors), new Set(headings.map((entry) => entry.id)))
  assert.equal(anchors.length, headings.length)
  assert.ok(!page.html.includes('id="aclaracion-4a"'), 'a covered sub-section is not printed twice')
  assert.ok(page.html.includes('id="aclaracion-4b"'))

  const ids = new Set(anchors.map((id) => `aclaracion-${id}`))
  for (const candidate of built.pages) {
    for (const match of candidate.html.matchAll(/href="\/aclaraciones\/#(aclaracion-[a-z0-9]+)"/g)) {
      assert.ok(ids.has(match[1]), `${candidate.route}: dangling ${match[1]}`)
    }
  }
})

test('sitemap lists the home page and every generated route', () => {
  const locs = [...built.sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1])
  assert.ok(locs.includes(`${site}/`))
  assert.equal(locs.length, built.pages.length + 1)
  for (const page of built.pages) {
    assert.ok(locs.includes(`${site}${page.route}`), `${page.route} missing from sitemap`)
  }
})

test('study text is escaped, never trusted as markup', () => {
  const hostile = {
    meta: { generated: '2026-01-01', questionCount: 1 },
    topics: [{ id: '1', label: 'Tema <b>raro</b>', rulesPage: 1 }],
    questions: [
      {
        id: '1.1',
        topic: '1',
        text: '¿<script>alert(1)</script> & compañía?',
        options: [
          { letter: 'a', text: '<img src=x onerror=alert(1)>' },
          { letter: 'b', text: 'normal' },
        ],
        answer: ['a'],
        rules: '1:1',
      },
    ],
  }
  const tinyRules = {
    meta: { generated: '2026-01-01', source: 'Reglas & <fuente>' },
    paragraphs: { '1:1': { page: 1, text: '<b>texto</b> & más' } },
    aclaraciones: { 1: { page: 2, title: '<i>título</i>', text: '<u>cuerpo</u>' } },
    directrices: {},
  }
  const hostileBuilt = buildPages({ data: hostile, rules: tinyRules, site, shell })
  const topicPage = hostileBuilt.pages.find((page) => page.route.startsWith('/temas/') && page.route !== '/temas/')
  assert.ok(!topicPage.html.includes('<script>alert(1)</script>'))
  assert.ok(topicPage.html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'))
  assert.ok(!topicPage.html.includes('<img src=x'))
  assert.ok(topicPage.html.includes('&lt;img src=x onerror=alert(1)&gt;'))

  const rulePage = hostileBuilt.pages.find((page) => page.route === '/reglas/1/')
  assert.ok(!rulePage.html.includes('<b>texto</b>'))
  assert.ok(rulePage.html.includes('&lt;b&gt;texto&lt;/b&gt; &amp; más'))
})

test('slugify strips accents and keeps urls readable', () => {
  assert.equal(slugify('El lanzamiento de 7 metros'), 'el-lanzamiento-de-7-metros')
  assert.equal(slugify('Sanciones · reglamento (IHF)'), 'sanciones-reglamento-ihf')
  assert.equal(slugify('Árbitros y señalización'), 'arbitros-y-senalizacion')
})
