import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { buildPages, buildNotFound, buildSearchIndex, clarificationEntries, searchKey, slugify } from '../seo/pages.mjs'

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
    const valid =
      route === '/temas/' ||
      /^\/temas\/preguntas\/[a-z0-9-]+\/$/.test(route) ||
      /^\/(reglas|aclaraciones|temas|terminos|cookies|privacidad)\/([a-z0-9-]+\/)?$/.test(route)
    assert.ok(valid, route)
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
    const route = `/temas/preguntas/${slugify(`${topic.id} ${topic.label}`)}/`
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

test('topic pages head with their rule number and title', () => {
  const chapters = new Set(
    Object.keys(rules.paragraphs).map((key) => Number(key.split(':')[0])),
  )
  for (const topic of data.topics) {
    const route = `/temas/preguntas/${slugify(`${topic.id} ${topic.label}`)}/`
    const page = built.pages.find((candidate) => candidate.route === route)
    const chapter = Number(topic.id)
    const expected = chapters.has(chapter) ? `Regla ${topic.id}: ${topic.label}` : topic.label
    const heading = page.html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1] || ''
    assert.ok(textOf(heading).includes(expected), `${route}: h1 should read "${expected}"`)
    const title = page.html.match(/<title>([^<]+)<\/title>/)?.[1] || ''
    assert.ok(
      title.startsWith(chapters.has(chapter) ? `Regla ${topic.id}:` : topic.label),
      `${route}: title "${title}" should lead with the rule`,
    )
  }
})

test('topic pages live under /temas/preguntas/ and link nowhere else', () => {
  const topicPages = built.pages.filter((page) => page.route.startsWith('/temas/') && page.route !== '/temas/')
  assert.ok(topicPages.length >= data.topics.length)
  for (const page of topicPages) {
    assert.match(page.route, /^\/temas\/preguntas\/[a-z0-9-]+\/$/)
    assert.ok(
      page.html.includes(`<link rel="canonical" href="${site}${page.route}">`),
      `${page.route}: canonical follows the new path`,
    )
    assert.ok(built.sitemap.includes(`<loc>${site}${page.route}</loc>`), `${page.route}: sitemap`)
  }

  const topic = data.topics.find((entry) => entry.id === '5')
  const slug = slugify(`${topic.id} ${topic.label}`)
  const route = `/temas/preguntas/${slug}/`
  assert.ok(!built.pages.some((page) => page.route === `/temas/${slug}/`), 'old route is gone')
  assert.ok(!built.sitemap.includes(`${site}/temas/${slug}/`), 'sitemap drops the old route')

  const hub = built.pages.find((page) => page.route === '/temas/')
  assert.ok(hub.html.includes(`href="${route}"`), 'hub links to the new path')
  assert.ok(!hub.html.includes(`href="/temas/${slug}/"`), 'hub drops the old path')
  const rule = built.pages.find((page) => page.route === '/reglas/5/')
  assert.ok(rule.html.includes(`href="${route}"`), 'rule page links to the new path')

  const search = buildSearchIndex({ data, rules })
  for (const entry of search.preguntas) {
    assert.match(entry.href, /^\/temas\/preguntas\/[a-z0-9-]+\/#pregunta-/, entry.href)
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

const descriptionOf = (page) => page.html.match(/<meta name="description" content="([^"]+)">/)?.[1] || ''

test('counts agree with their noun', () => {
  for (const page of built.pages) {
    assert.doesNotMatch(page.html, /\b1 (párrafos|directrices)\b/, `${page.route}: singular count`)
  }
})

test('topic descriptions carry the rules their questions cite', () => {
  const tails = new Set()
  for (const topic of data.topics) {
    const route = `/temas/preguntas/${slugify(`${topic.id} ${topic.label}`)}/`
    const page = built.pages.find((candidate) => candidate.route === route)
    const description = descriptionOf(page)
    assert.ok(description.startsWith(`${topic.label}:`), `${route}: label first`)

    const questions = data.questions.filter((question) => question.topic === topic.id)
    assert.ok(description.includes(`${questions.length} preguntas`), `${route}: count`)

    const chapters = [
      ...new Set(
        questions
          .map((question) => String(question.rules || '').match(/^(\d+)(?:[.:]|$)/)?.[1])
          .filter(Boolean),
      ),
    ]
    if (chapters.length && chapters.length <= 4) {
      for (const chapter of chapters) {
        assert.ok(new RegExp(`\\b${chapter}\\b`).test(description), `${route}: cites rule ${chapter}`)
      }
    } else if (chapters.length > 4) {
      assert.ok(description.includes(`${chapters.length} reglas distintas`), `${route}: cites the rule tally`)
    }
    tails.add(description.slice(topic.label.length))
  }
  assert.equal(tails.size, data.topics.length, 'every topic meta says something of its own')
})

test('rule descriptions name their paragraph span and agree in number', () => {
  for (const chapter of [7, 18]) {
    const page = built.pages.find((candidate) => candidate.route === `/reglas/${chapter}/`)
    const keys = Object.keys(rules.paragraphs).filter((key) => Number(key.split(':')[0]) === chapter)
    const description = descriptionOf(page)
    assert.ok(
      description.includes(`Regla ${chapter}: ${keys.length} párrafos (${keys[0]}–${keys.at(-1)})`),
      `reglas/${chapter}: ${description}`,
    )
  }
  assert.ok(
    descriptionOf(built.pages.find((candidate) => candidate.route === '/reglas/7/')).includes('1 directriz.'),
    'a single guideline stays singular',
  )
})

test('the rule index names what each paragraph is about', () => {
  for (const chapter of [8, 4]) {
    const page = built.pages.find((candidate) => candidate.route === `/reglas/${chapter}/`)
    assert.ok(page, `reglas/${chapter}`)
    assert.match(page.html, /<nav aria-labelledby="[^"]+" data-study-toc/)

    const tocs = [...page.html.matchAll(/<nav[^>]*data-study-toc[^>]*>([\s\S]*?)<\/nav>/g)].map(
      (match) => match[1],
    )
    assert.ok(tocs.length >= 2, 'desktop and mobile indexes are both marked for the scroll spy')

    const keys = Object.keys(rules.paragraphs).filter((key) => Number(key.split(':')[0]) === chapter)
    for (const toc of tocs) {
      for (const key of keys) {
        const link = toc.match(new RegExp(`<a[^>]+href="#${slugify(key)}"[^>]*>([\\s\\S]{0,400}?)</a>`))
        assert.ok(link, `index link for ${key}`)
        const label = normalize(link[1].replace(/<[^>]*>/g, ' '))
        assert.ok(label.startsWith(key), `${key} keeps its reference`)
        assert.ok(label.length > key.length + 12, `${key} explains where it lands: ${label}`)
      }

      assert.ok(
        !/<a[^>]+href="#\d+-\d+"[^>]*>\s*\d+:\d+\s*<\/a>/.test(toc),
        'no bare "8:1"-only entries remain',
      )
    }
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

test('inline bullet runs become real lists without changing the words', () => {
  const cited = {
    meta: { generated: '2026-01-01', questionCount: 0 },
    topics: [],
    questions: [],
  }
  const bulleted = {
    meta: { generated: '2026-01-01', source: 'Reglas de Juego IHF - Septiembre 2025' },
    paragraphs: {},
    directrices: {},
    aclaraciones: {
      1: {
        page: 3,
        title: 'OBJETIVOS',
        text: 'OBJETIVOS La aplicación persigue: • reducir las fases (ejemplo: cinco contra seis; cuatro contra seis); • evitar los retrasos; • promover la defensa activa. Esto se juzga de forma coherente.',
      },
    },
  }
  const page = buildPages({ data: cited, rules: bulleted, site, shell }).pages.find(
    (candidate) => candidate.route === '/aclaraciones/',
  )
  assert.ok(page, '/aclaraciones route')
  assert.ok(page.html.includes('<ul class="mt-4 max-w-[70ch] space-y-2.5'), 'bullet run is a list')
  assert.equal(
    (page.html.match(/<li class="grid grid-cols-\[1\.25rem_minmax\(0,1fr\)\]/g) || []).length,
    3,
    'three bullet items',
  )
  assert.ok(
    page.html.includes('reducir las fases (ejemplo: cinco contra seis; cuatro contra seis)'),
    'a semicolon inside parentheses does not split the item',
  )
  assert.ok(
    textOf(page.html).includes('Esto se juzga de forma coherente.'),
    'prose after the list stays prose',
  )
  assert.match(
    page.html,
    /La aplicación persigue:<\/p>\s*<ul class="mt-4 max-w-\[70ch\]/,
    'the intro paragraph ends at the colon and the run starts a list',
  )
})

test('the clarifications index leads with the reference and is scannable', () => {
  const page = built.pages.find((candidate) => candidate.route === '/aclaraciones/')
  const aside = page.html.match(/<aside[\s\S]*?<\/aside>/)[0]

  assert.ok(aside.includes('Aclaraciones · 8'), 'the index states its scope')
  assert.match(
    aside,
    /class="block font-display[^"]*">2:4-6<\/span>/,
    'the official reference moves to its own slot',
  )
  assert.ok(
    aside.includes('Ejecución del golpe franco'),
    'titles are sentence case in the index',
  )
  assert.ok(!aside.includes('EJECUCIÓN DEL GOLPE FRANCO'), 'no shouting index entries')
  assert.match(aside, /class="[^"]*pl-6[^"]*"[^>]*href="#aclaracion-4b"/, 'sub-sections are indented')
  assert.equal((aside.match(/pl-6/g) || []).length, 4, 'B, C, D and E sit under clarification 4')

  assert.ok(
    page.html.includes('EJECUCIÓN DEL GOLPE FRANCO DESPUÉS DE LA SEÑAL FINAL (2:4-6)'),
    'the article heading keeps the official text verbatim',
  )
})

test('glued official sub-headings become headings without changing words', () => {
  const page = built.pages.find((candidate) => candidate.route === '/aclaraciones/')
  const headings = [...page.html.matchAll(/<h3 class="[^"]*font-display[^"]*">([\s\S]*?)<\/h3>/g)].map(
    (match) => match[1],
  )

  assert.ok(headings.includes('A. DIRECTRICES GENERALES'), 'carried title becomes a heading')
  assert.ok(headings.includes('CONCEPTO GENERAL SOBRE EL JUEGO'), 'the next caps run is its own heading')
  assert.ok(headings.includes('OBSERVACIÓN DEL JUEGO PASIVO'), 'a heading after a list is hoisted too')

  for (const heading of headings) {
    assert.match(heading, /^[A-ZÁÉÍÓÚÑÜ0-9 .,:()\-–ºª]+$/, `headings stay caps-only: ${heading}`)
  }

  assert.match(
    page.html,
    /CONCEPTO GENERAL SOBRE EL JUEGO<\/h3>\s*<p[^>]*>Con las reglas sobre el juego pasivo/,
    'the paragraph now starts at the sentence',
  )
})

test('each section hub ships a search panel for its own index', () => {
  const hubs = [
    ['/reglas/', '/search/reglas.json', 'Buscar en las reglas'],
    ['/aclaraciones/', '/search/aclaraciones.json', 'Buscar en las aclaraciones'],
    ['/temas/', '/search/preguntas.json', 'Buscar en las preguntas'],
  ]
  for (const [route, index, label] of hubs) {
    const page = built.pages.find((candidate) => candidate.route === route)
    assert.ok(page, route)
    assert.ok(page.html.includes(`data-index="${index}"`), `${route}: index url`)
    assert.ok(page.html.includes(label), `${route}: label`)
    assert.ok(page.html.includes('data-search-results'), `${route}: results list`)
    assert.ok(page.html.includes('role="status"'), `${route}: live count`)
    assert.ok(page.html.includes('querySelector(\'[data-search]\')'), `${route}: script`)
  }

  for (const route of ['/reglas/8/', '/temas/preguntas/1-el-terreno-de-juego/']) {
    const page = built.pages.find((candidate) => candidate.route === route)
    assert.ok(page, route)
    assert.ok(page.html.includes('data-filter='), `${route}: scoped to its own items`)
  }
})

test('every study search ships a clear control', () => {
  let panels = 0
  for (const page of built.pages) {
    const count = (page.html.match(/<section data-search/g) || []).length
    if (!count) continue
    panels += count
    assert.equal(
      (page.html.match(/data-search-clear/g) || []).length >= 1,
      true,
      `${page.route}: clear button`,
    )
    assert.match(page.html, /data-search-clear[^>]*aria-label="Borrar búsqueda"/)
    assert.match(page.html, /class="search-input[^"]*"/)
    assert.match(page.html, /clear\.hidden = !input\.value/, 'the clear control follows the input value')
  }
  assert.ok(panels >= 5, 'hubs and detail pages all carry the search panel')
})

test('detail pages scope the search to their own section', () => {
  const chapter = built.pages.find((candidate) => candidate.route === '/reglas/8/')
  assert.ok(chapter.html.includes('data-index="/search/reglas.json"'))
  assert.ok(chapter.html.includes('data-filter="/reglas/8/"'))
  assert.ok(chapter.html.includes('Buscar en la regla 8'))

  const topic = built.pages.find((candidate) => candidate.route === '/temas/preguntas/1-el-terreno-de-juego/')
  assert.ok(topic.html.includes('data-index="/search/preguntas.json"'))
  assert.ok(topic.html.includes('data-filter="/temas/preguntas/1-el-terreno-de-juego/"'))
  assert.ok(topic.html.includes('Buscar en este tema'))
})

test('section search indexes each section with anchors that exist', () => {
  const search = buildSearchIndex({ data, rules })
  const pageFor = (route) => built.pages.find((candidate) => candidate.route === route)

  assert.equal(search.reglas.length, Object.keys(rules.paragraphs).length)
  assert.equal(search.aclaraciones.length, clarificationEntries(rules).filter((entry) => !entry.fragment).length)
  assert.equal(search.preguntas.length, data.questions.length)

  for (const [section, entries] of Object.entries(search)) {
    for (const entry of entries) {
      assert.ok(entry.href.includes('#'), `${section}: deep link`)
      assert.equal(entry.text, searchKey(entry.text), `${section}: haystack is normalised`)
      assert.equal(entry.text, entry.text.toLowerCase())
      assert.ok(entry.excerpt.length > 0 && entry.excerpt.length <= 151, `${section}: excerpt`)

      const [route, anchor] = entry.href.split('#')
      const page = pageFor(route)
      assert.ok(page, `${section}: ${route} exists`)
      assert.ok(page.html.includes(`id="${anchor}"`), `${section}: ${entry.href} resolves`)
    }
  }

  const questions = search.preguntas.find((entry) => entry.text.includes('portero'))
  assert.ok(questions, 'questions are searchable by body text')
  assert.equal(search.preguntas[0].title, '', 'question excerpts do not leak answers into the title')
})

test('searchKey folds accents and case for both sides of the comparison', () => {
  assert.equal(searchKey('EJECUCIÓN DEL GOLPE'), 'ejecucion del golpe')
  assert.equal(searchKey('  Juego   PASIVO  '), 'juego pasivo')
  assert.equal(searchKey('8:5'), '8:5')
})

test('apartados glued inside a paragraph are split like the PDF', () => {
  const page = built.pages.find((candidate) => candidate.route === '/aclaraciones/')

  assert.match(
    page.html,
    /<h3[^>]*>B2\. UN JUGADOR RETRASA LA EJECUCIÓN DE UN SAQUE<\/h3>\s*<p[^>]*>Ejemplos:<\/p>/,
    'B2 becomes its own heading and "Ejemplos:" its own paragraph',
  )
  assert.ok(
    page.html.includes('B. INTERRUPCIÓN POR OTRAS CAUSAS, POR EJEMPLO, CONDUCTA ANTIDEPORTIVA EN LA ZONA DE CAMBIOS</h3>'),
    'a truncated dataset title is completed by the inline run',
  )
  assert.match(
    page.html,
    /<h3 class="[^"]*pl-4[^"]*">1\. INTERVENCIÓN POR PARTE DEL CRONOMETRADOR<\/h3>/,
    'the numbered apartado under B is indented',
  )
  assert.match(
    page.html,
    /<h3 class="(?![^"]*pl-4)[^"]*">A\. CAMBIO ANTIRREGLAMENTARIO/,
    'a lettered section stays at the top level',
  )
  assert.ok(
    !/<p[^>]*>[^<]*\bB2\. [A-ZÁÉÍÓÚÑÜ]/.test(page.html),
    'no apartado marker survives inside a paragraph',
  )
})

test('the home description sells the site and the notice lives in one place', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  const description = html.match(/<meta name="description" content="([^"]+)">/)?.[1] || ''
  assert.ok(description.length >= 80 && description.length <= 160, `description is ${description.length} chars`)
  assert.match(description, /\d{3} preguntas/, 'it names the size of the catalogue')
  assert.ok(!/vinculaci[oó]n/i.test(description), 'the legal notice does not open the search snippet')

  // One visible line in the footer and one machine-readable field for schema.
  // The header used to repeat it too, which is the sentence that read as filler.
  assert.equal((html.match(/vinculación con la IHF/g) || []).length, 2, 'notice count')
  assert.ok(!html.includes('sin vinculación con IHF/RFEBM'), 'the header badge does not repeat it')
})

test('the legal pages exist and the footer links to them', () => {
  const routes = ['/privacidad/', '/terminos/', '/cookies/']
  for (const route of routes) {
    const page = built.pages.find((candidate) => candidate.route === route)
    assert.ok(page, `${route} is generated`)
    assert.match(page.html, /<h1[^>]*>/, `${route}: heading`)
    assert.ok(descriptionOf(page).length <= 160, `${route}: description`)
  }

  const home = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  assert.match(
    home,
    /<p class="footer-copy[^>]*>Privacidad: tus datos se quedan en tu navegador\. <a[^>]+href="\/privacidad\/"/,
    'the footer keeps the one-line summary and links to the policy',
  )
  const columnStart = home.indexOf('>Proyecto</h2>')
  assert.ok(columnStart > 0, 'the footer keeps a Proyecto column')
  const column = home.slice(columnStart, home.indexOf('</div>', columnStart))
  for (const route of routes) {
    const hits = column.split(`href="${route}"`).length - 1
    assert.equal(hits, 1, `${route} lives once, inside the Proyecto column`)
  }
})

test('the privacy page names the controller and the rights', () => {
  const privacy = built.pages.find((candidate) => candidate.route === '/privacidad/')
  assert.match(privacy.html, /Responsable y alcance/)
  assert.match(privacy.html, /Santi Martínez/)
  assert.match(privacy.html, /Agencia Española de Protección de Datos/)
  assert.ok(privacy.html.includes('href="/cookies/"'), 'it links to the cookie notice')
  assert.ok(privacy.html.includes('href="/terminos/"'), 'it links to the terms')
  assert.ok(!privacy.html.includes('undefined'), 'no template placeholder leaked')
})

test('the cookie notice matches what the site does', () => {
  const cookies = built.pages.find((candidate) => candidate.route === '/cookies/')
  assert.match(cookies.html, /no instala cookies propias ni de terceros/)
  assert.match(cookies.html, /almacenamiento local del navegador/)
  assert.match(cookies.html, /Netlify/)

  const terms = built.pages.find((candidate) => candidate.route === '/terminos/')
  assert.match(terms.html, /no sustituye la formación/)
  assert.match(terms.html, /legislación española/)
})

test('the header offers a Contenido menu with the three sections', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  const menu = html.indexOf('data-content-menu')
  assert.ok(menu > 0, 'Contenido disclosure exists')
  assert.ok(html.includes('>Contenido<'), 'the menu is named Contenido')

  const navStart = html.indexOf('<nav aria-label="Contenido"')
  const nav = html.slice(navStart, html.indexOf('</nav>', navStart))
  assert.ok(nav.includes('href="/"'), 'the menu links back to the main page')
  assert.ok(nav.includes('>Inicio<'), 'that link is called Inicio')
  for (const href of ['/reglas/', '/aclaraciones/', '/temas/']) {
    assert.ok(nav.includes(`href="${href}"`), `${href} lives inside the menu`)
  }

  assert.ok(html.includes("querySelectorAll('[data-content-menu]')"), 'dismissal script ships')
})

test('user-facing copy uses Castilian Spanish, not Rioplatense', () => {
  const voseo =
    /\b(Escribí|Buscá|Elegí|Prepará|Marcá|Seleccioná|Probá|Volvé|Mirá|Tocá|Revisá|Descargá|Empezá|Continuá|Completá|Ingresá|Usá|Poné|Hacé|Andá|Fijate|Decime|Esperá|Guardá|Cerrá|Abrí|Salí|Activá|Desactivá|Quitá|Ocultá|Mostrá|Enviá|Compartí|Copiá|Bajá|Subí|Armá|tenés|podés|querés|sabés|sos)\b/

  const findings = []
  const check = (label, text) => {
    const match = text.match(voseo)
    if (match) findings.push(`${label}: ${match[0]}`)
  }

  check('index.html', readFileSync(new URL('../index.html', import.meta.url), 'utf8'))
  for (const page of built.pages) check(page.route, page.html)

  const scriptsRoot = new URL('../scripts/', import.meta.url)
  const walk = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const url = new URL(entry.name + (entry.isDirectory() ? '/' : ''), directory)
      if (entry.isDirectory()) walk(url)
      else if (entry.name.endsWith('.js')) check(`scripts/${entry.name}`, readFileSync(url, 'utf8'))
    }
  }
  walk(scriptsRoot)

  assert.deepEqual(findings, [])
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

test('pager cards can shrink inside a phone-width column', () => {
  const detail = built.pages.filter((page) => page.route.startsWith('/temas/') && page.route !== '/temas/')
  assert.ok(detail.length > 0)
  for (const page of detail.slice(0, 5)) {
    const pager = page.html.slice(page.html.indexOf('<nav aria-label="Páginas de'))
    assert.match(pager, /class="group flex min-w-0 items-center gap-3/)
  }
})

test('the 404 page keeps the site chrome and stays out of the index', () => {
  const html = buildNotFound({ site, shell })
  assert.match(html, /<meta name="robots" content="noindex, follow">/)
  assert.match(html, /No encontramos esa página/)
  assert.match(html, /href="\/temas\/"/)
  assert.match(html, /<header>/)
  assert.match(html, /<footer>/)
  assert.ok(!built.sitemap.includes('404'), 'the 404 is never listed in the sitemap')
})

test('the 404 page searches, shows the requested path and lists the whole directory', () => {
  const html = buildNotFound({ site, shell, data, rules, pages: built.pages })

  // Search: the same panel the study pages ship, aimed at the question index.
  assert.ok(html.includes('data-index="/search/preguntas.json"'), '404 searches the catalogue')
  assert.ok(html.includes('Buscar en las preguntas'))
  assert.ok(html.includes("querySelector('[data-search]')"), 'the search script ships')

  // The requested path is written by the script, so it waits hidden.
  assert.match(html, /<div id="not-found-where"[^>]*hidden/)
  assert.ok(html.includes('id="not-found-path"'))
  assert.match(html, /<section[^>]*id="not-found-suggestions"[^>]*hidden/)
  assert.ok(html.includes('data-suggestion-list'))

  // The route list the suggestion script reads carries every real URL.
  const raw = html.match(/<script type="application\/json" id="not-found-routes">([\s\S]*?)<\/script>/)?.[1]
  assert.ok(raw, 'routes JSON embedded')
  const routes = JSON.parse(raw)
  const paths = new Set(routes.map((route) => route.path))
  assert.ok(paths.has('/'), 'home is suggested')
  for (const page of built.pages) assert.ok(paths.has(page.route), `${page.route} is in the route list`)
  for (const route of routes) {
    assert.ok(route.label && route.label.length > 1, `${route.path}: has a label`)
    assert.ok(!route.label.includes('undefined'), `${route.path}: no undefined leaked`)
  }

  // Directory: every topic and every chapter, generated from the dataset.
  for (const topic of data.topics) {
    assert.ok(html.includes(`href="${topicRoute(topic)}"`), `404 links topic ${topic.id}`)
  }
  const chapters = [...new Set(Object.keys(rules.paragraphs).map((key) => Number(key.split(':')[0])))].sort(
    (a, b) => a - b,
  )
  for (const chapter of chapters) {
    assert.ok(html.includes(`href="/reglas/${chapter}/"`), `404 links regla ${chapter}`)
  }
  assert.ok(html.includes('Los 19 temas') || html.includes('Temas y preguntas'))
  assert.match(html, /<meta name="robots" content="noindex, follow">/)
})

test('grid sections span the container width instead of a narrower cap', () => {
  const html = buildNotFound({ site, shell, data, rules, pages: built.pages })
  // The 404 directory mirrors the hub grids, which run edge to edge inside main.
  assert.ok(!html.includes('max-w-3xl'), 'the 404 keeps no narrower cap on its blocks')
  assert.match(html, /<section class="mt-10" aria-labelledby="temas-404">/, 'topics directory spans the container')
  assert.match(html, /<section class="mt-10" aria-labelledby="reglas-404">/, 'rules directory spans the container')
  assert.ok(
    html.includes('<ul class="mt-4 grid overflow-hidden rounded-md border border-slate-200/80 bg-slate-200/70 shadow-card dark:border-slate-800 dark:bg-slate-800 sm:grid-cols-2 sm:gap-px">'),
    'directory grids keep the hub list styling',
  )
  // Same rule on every generated page: no section is capped below the container.
  for (const page of built.pages) {
    assert.ok(!/<section[^>]*\bmax-w-(2xl|3xl)\b/.test(page.html), `${page.route}: section not capped`)
  }
})

test('the 404 suggestion script points a mistyped URL at the nearest page', () => {
  const html = buildNotFound({ site, shell, data, rules, pages: built.pages })
  const raw = html.match(/<script type="application\/json" id="not-found-routes">([\s\S]*?)<\/script>/)?.[1]
  const script = html
    .split('<script>')
    .map((block) => block.split('</script>')[0])
    .find((block) => block.includes('not-found-suggestions'))
  assert.ok(script, 'the suggestion script ships inline')

  const run = (pathname) => {
    const makeNode = () => ({
      textContent: '',
      hidden: false,
      href: '',
      className: '',
      children: [],
      appendChild (child) {
        this.children.push(child)
        return child
      },
    })
    const where = Object.assign(makeNode(), { hidden: true })
    const target = makeNode()
    const routes = makeNode()
    routes.textContent = raw
    const list = makeNode()
    const box = Object.assign(makeNode(), {
      hidden: true,
      querySelector (selector) {
        return selector === '[data-suggestion-list]' ? list : null
      },
    })
    const nodes = {
      'not-found-where': where,
      'not-found-path': target,
      'not-found-routes': routes,
      'not-found-suggestions': box,
    }
    const document = {
      getElementById (id) {
        return nodes[id] || null
      },
      createElement () {
        return makeNode()
      },
    }
    new Function('window', 'document', script)({ location: { pathname } }, document)
    return { where, target, box, links: list.children.map((item) => item.children[0]) }
  }

  // A rule number that does not exist falls back to the rule hub.
  const missingRule = run('/reglas/99/')
  assert.equal(missingRule.where.hidden, false, 'the requested path is shown')
  assert.equal(missingRule.target.textContent, '/reglas/99/')
  assert.equal(missingRule.box.hidden, false)
  assert.deepEqual(
    missingRule.links.map((link) => link.href),
    ['/reglas/'],
    'an out-of-range rule offers the rule hub instead of a random chapter',
  )

  // A slug typed without its number still finds the topic.
  const slugOnly = run('/temas/preguntas/el-balon/')
  assert.equal(slugOnly.links[0].href, topicRoute(data.topics.find((topic) => topic.id === '3')))
  assert.ok(slugOnly.links.length <= 3, 'at most three suggestions')

  // A leading zero names the same chapter.
  const leadingZero = run('/reglas/08/')
  assert.equal(leadingZero.links[0].href, '/reglas/8/')

  // Nothing close: the box stays hidden and no link is invented.
  const unknown = run('/una-cosita-cualquiera/')
  assert.equal(unknown.box.hidden, true)
  assert.equal(unknown.links.length, 0)
})

test('no generated page ships text below 12px', () => {
  for (const page of built.pages) {
    assert.doesNotMatch(page.html, /text-\[1[01]px\]/, `no sub-12px text on ${page.route}`)
  }
})

test('navigation links reach the 24px tap target', () => {
  for (const page of built.pages.slice(0, 4)) {
    assert.match(page.html, /class="inline-flex min-h-6 items-center rounded px-1 transition/)
    assert.doesNotMatch(page.html, /class="rounded px-1 transition/)
  }
})

// --- structured data -----------------------------------------------------

const jsonLdBlocks = (page) =>
  [...page.html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((match) =>
    JSON.parse(match[1]),
  )

const jsonLdByType = (page, type) => jsonLdBlocks(page).find((entry) => entry['@type'] === type)

const topicRoute = (topic) => `/temas/preguntas/${slugify(`${topic.id} ${topic.label}`)}/`

test('article pages date and sign their content', () => {
  const dated = buildPages({
    data,
    rules,
    site,
    shell,
    lastmod: {
      home: '2026-12-01',
      topics: '2026-12-02',
      rules: '2026-12-03',
      clarifications: '2026-12-04',
      legal: '2026-12-05',
    },
  })
  const articles = dated.pages.filter((page) => jsonLdByType(page, 'Article'))
  const chapters = new Set(Object.keys(rules.paragraphs).map((key) => Number(key.split(':')[0])))
  assert.ok(articles.length >= chapters.size + 1, 'every rule chapter and the clarifications page carry an Article')

  for (const page of articles) {
    const article = jsonLdByType(page, 'Article')
    for (const field of ['datePublished', 'dateModified']) {
      assert.match(article[field], /^\d{4}-\d{2}-\d{2}$/, `${page.route}: ${field}`)
    }
    assert.ok(article.dateModified >= article.datePublished, `${page.route}: modified never precedes published`)
    assert.equal(article.image, shell.ogImage, `${page.route}: image`)
    assert.equal(article.mainEntityOfPage, article.url, `${page.route}: main entity`)
    assert.equal(article.author['@type'], 'Person', `${page.route}: author type`)
    assert.ok(article.author.name, `${page.route}: author name`)
    assert.equal(article.publisher['@type'], 'Organization', `${page.route}: publisher type`)
    assert.ok(
      article.publisher.logo?.url?.startsWith(site),
      `${page.route}: publisher logo is served from this site`,
    )
  }

  // Git dates win over the dataset date, and each group follows its own boundary.
  const chapter = dated.pages.find((page) => page.route === '/reglas/1/')
  assert.equal(jsonLdByType(chapter, 'Article').dateModified, '2026-12-03')
  const clarifications = dated.pages.find((page) => page.route === '/aclaraciones/')
  assert.equal(jsonLdByType(clarifications, 'Article').dateModified, '2026-12-04')
  // A build with no history still dates its articles; it never ships an empty field.
  const fallback = built.pages.find((page) => page.route === '/reglas/1/')
  assert.match(jsonLdByType(fallback, 'Article').datePublished, /^\d{4}-\d{2}-\d{2}$/)
})

test('collection hubs list their items as an ItemList', () => {
  const hub = built.pages.find((page) => page.route === '/temas/')
  const collection = jsonLdByType(hub, 'CollectionPage')
  assert.ok(collection, '/temas/ carries a CollectionPage')
  assert.equal(collection.mainEntity['@type'], 'ItemList')
  assert.equal(collection.mainEntity.numberOfItems, data.topics.length)
  assert.deepEqual(
    collection.mainEntity.itemListElement.map((item) => item.position),
    data.topics.map((_, index) => index + 1),
  )
  const urls = collection.mainEntity.itemListElement.map((item) => item.url)
  for (const topic of data.topics) {
    assert.ok(urls.includes(`${site}${topicRoute(topic)}`), `/temas/: item for ${topic.id}`)
  }

  const rulesHub = built.pages.find((page) => page.route === '/reglas/')
  const ruleCollection = jsonLdByType(rulesHub, 'CollectionPage')
  assert.ok(ruleCollection, '/reglas/ carries a CollectionPage')
  const chapters = [...new Set(Object.keys(rules.paragraphs).map((key) => Number(key.split(':')[0])))].sort(
    (a, b) => a - b,
  )
  const chapterUrls = ruleCollection.mainEntity.itemListElement.map((item) => item.url)
  assert.equal(chapterUrls.length, chapters.length)
  for (const chapter of chapters) assert.ok(chapterUrls.includes(`${site}/reglas/${chapter}/`))
})

test('the home page declares the site and its publisher', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((match) =>
    JSON.parse(match[1]),
  )
  const graph = blocks.flatMap((block) => block['@graph'] || [block])
  const website = graph.find((entry) => entry['@type'] === 'WebSite')
  const organization = graph.find((entry) => entry['@type'] === 'Organization')
  const app = graph.find((entry) => entry['@type'] === 'WebApplication')
  assert.ok(website && organization && app, 'WebSite, Organization and WebApplication are all declared')
  assert.equal(website.url, 'https://reglasbalonmano.com/')
  assert.equal(organization.url, 'https://reglasbalonmano.com/')
  assert.ok(organization.logo?.url?.startsWith('https://reglasbalonmano.com/'), 'publisher logo')
  assert.ok(Array.isArray(organization.sameAs) && organization.sameAs.length >= 2, 'official profiles')
  for (const url of organization.sameAs) {
    assert.match(url, /^https:\/\//, `sameAs ${url}`)
    assert.ok(html.includes(`href="${url}"`), `sameAs ${url} is linked from the page`)
  }
})

test('machine-only files stay out of the index', () => {
  const toml = readFileSync(new URL('../netlify.toml', import.meta.url), 'utf8')
  const blocks = toml.split('[[headers]]').slice(1)
  for (const file of ['/llms.txt', '/security.txt', '/.well-known/security.txt', '/sw.js', '/sw-manifest.json']) {
    const block = blocks.find((entry) => entry.includes(`for = "${file}"`))
    assert.ok(block, `netlify.toml declares a header block for ${file}`)
    assert.match(block, /x-robots-tag = "noindex"/i, `${file} sends noindex`)
  }
  // The directive must never widen to the pages themselves.
  assert.ok(!blocks.some((block) => block.includes('for = "/*"') && /x-robots-tag/i.test(block)))
  // Crawlers still need to read these files; noindex is not a robots.txt block.
  const robots = readFileSync(new URL('../public/robots.txt', import.meta.url), 'utf8')
  assert.doesNotMatch(robots, /Disallow: \/(llms\.txt|security\.txt|sw\.js|sw-manifest\.json)/)
})

// --- internal linking ----------------------------------------------------

const relatedSection = (page) =>
  page.html.match(/<section[^>]*aria-labelledby="temas-relacionados"[^>]*>[\s\S]*?<\/section>/)?.[0] || ''

const ruleTopicsSection = (page) =>
  page.html.match(/<section[^>]*aria-labelledby="preguntas-por-tema"[^>]*>[\s\S]*?<\/section>/)?.[0] || ''

const hrefsIn = (html) => [...html.matchAll(/href="(\/[^"#?]*)"/g)].map((match) => match[1])

test('topic pages link the topics whose questions cite the same rules', () => {
  const routeOf = (id) => {
    const topic = data.topics.find((entry) => entry.id === id)
    return topicRoute(topic)
  }
  // Only topics 5, 6 and 12 cite rule 1, so those are the three neighbours of topic 1.
  const terrain = built.pages.find((page) => page.route === routeOf('1'))
  const section = relatedSection(terrain)
  assert.ok(section, 'topic 1 ships a related-topics section')
  assert.match(section, /<h2[^>]*>Temas relacionados<\/h2>/)
  assert.deepEqual(new Set(hrefsIn(section)), new Set(['5', '6', '12'].map((id) => routeOf(id))))

  // El balón only cites rule 3, which no other topic cites: no section instead of an empty one.
  const ball = built.pages.find((page) => page.route === routeOf('3'))
  assert.ok(!relatedSection(ball), 'topic 3 has no neighbours and ships no empty section')

  const topicRoutes = new Set(data.topics.map((topic) => topicRoute(topic)))
  for (const topic of data.topics) {
    const page = built.pages.find((candidate) => candidate.route === topicRoute(topic))
    const links = hrefsIn(relatedSection(page))
    assert.ok(links.length <= 4, `${page.route}: at most four related topics`)
    assert.ok(!links.includes(page.route), `${page.route}: never links itself`)
    for (const href of links) {
      assert.ok(topicRoutes.has(href), `${page.route}: related link ${href} is a real topic`)
    }
  }
})

test('rule pages link every topic whose questions cite the rule', () => {
  const rule = built.pages.find((page) => page.route === '/reglas/8/')
  const section = ruleTopicsSection(rule)
  assert.ok(section, '/reglas/8/ ships a topics section')
  assert.match(section, /<h2[^>]*>Preguntas por tema<\/h2>/)
  const links = hrefsIn(section)
  const topicRoutes = new Set(data.topics.map((topic) => topicRoute(topic)))
  for (const href of links) assert.ok(topicRoutes.has(href), `/reglas/8/: link ${href} is a real topic`)
  assert.ok(links.includes(topicRoute(data.topics.find((topic) => topic.id === '2'))))
  assert.ok(links.includes(topicRoute(data.topics.find((topic) => topic.id === '8'))))
  assert.ok(links.includes(topicRoute(data.topics.find((topic) => topic.id === 'SAR'))))
  assert.ok(links.length >= 10, 'every citing topic is listed, not just the chapter namesake')

  // Rule 3 is cited by one topic only; the section still names it.
  const ball = built.pages.find((page) => page.route === '/reglas/3/')
  assert.deepEqual(hrefsIn(ruleTopicsSection(ball)), [topicRoute(data.topics.find((topic) => topic.id === '3'))])
})

test('topic pages list their questions as an ItemList', () => {
  for (const topic of data.topics) {
    const route = topicRoute(topic)
    const page = built.pages.find((candidate) => candidate.route === route)
    const questions = data.questions.filter((question) => question.topic === topic.id)
    const collection = jsonLdByType(page, 'CollectionPage')
    assert.equal(collection.mainEntity['@type'], 'ItemList', `${route}: ItemList`)
    assert.equal(collection.mainEntity.numberOfItems, questions.length, `${route}: item count`)
    const items = collection.mainEntity.itemListElement
    assert.equal(items.length, questions.length, `${route}: every question listed`)
    assert.deepEqual(
      items.map((item) => item.position),
      questions.map((_, index) => index + 1),
      `${route}: positions are 1..n`,
    )
    items.forEach((item, index) => {
      const question = questions[index]
      const anchor = `pregunta-${slugify(question.id)}`
      assert.equal(item.name, question.text, `${route}: ${question.id} name`)
      assert.equal(item.url, `${site}${route}#${anchor}`, `${route}: ${question.id} url`)
      assert.ok(page.html.includes(`id="${anchor}"`), `${route}: anchor for ${question.id} exists`)
    })
  }
})

test('every rule chapter opens with a three-line summary in plain Spanish', () => {
  const chapters = [...new Set(Object.keys(rules.paragraphs).map((key) => Number(key.split(':')[0])))].sort(
    (a, b) => a - b,
  )
  assert.equal(chapters.length, 18)
  for (const chapter of chapters) {
    const page = built.pages.find((candidate) => candidate.route === `/reglas/${chapter}/`)
    const section =
      page.html.match(/<section[^>]*aria-labelledby="en-resumen"[^>]*>([\s\S]*?)<\/section>/)?.[1] || ''
    assert.ok(section, `reglas/${chapter}: summary section`)
    assert.match(section, new RegExp(`<h2[^>]*>La regla ${chapter} habla de:</h2>`), `reglas/${chapter}: heading`)

    const items = [...section.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((match) => match[1])
    assert.equal(items.length, 3, `reglas/${chapter}: exactly three lines`)
    for (const item of items) {
      const text = textOf(item)
      assert.ok(text.length >= 25, `reglas/${chapter}: line too short: ${text}`)
      const refs = [...item.matchAll(/href="([^"]+)"/g)].map((match) => match[1])
      assert.ok(refs.length >= 1, `reglas/${chapter}: line cites a paragraph: ${text}`)
      for (const href of refs) {
        assert.ok(href.startsWith(`/reglas/${chapter}/#`), `reglas/${chapter}: ${href} stays in the chapter`)
        const anchor = href.slice(href.indexOf('#') + 1)
        assert.ok(page.html.includes(`id="${anchor}"`), `reglas/${chapter}: anchor ${anchor} exists in the page`)
      }
    }
    // The summary names the chapter's span, not only its first paragraph.
    const cited = new Set(
      items
        .flatMap((item) => [...item.matchAll(/href="\/reglas\/\d+\/#([\d-]+)"/g)].map((match) => match[1])),
    )
    assert.ok(cited.size >= 2, `reglas/${chapter}: cites at least two paragraphs`)
  }
})

test('rule pages open with the same hero as the home page', () => {
  const home = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  const homeHero = home.match(/<div id="setup-hero"[^>]*>/)?.[0] || ''
  for (const token of ['from-brand-950 via-brand-900 to-brand-700', 'text-white']) {
    assert.ok(homeHero.includes(token), `the home hero carries ${token}`)
  }
  assert.ok(home.includes('class="hero-glow'), 'the home hero ships the glow layer')

  const headerOf = (chapter) => {
    const page = built.pages.find((candidate) => candidate.route === `/reglas/${chapter}/`)
    return { page, header: page.html.match(/<header[^>]*bg-gradient-to-br[\s\S]*?<\/header>/)?.[0] || '' }
  }

  for (const chapter of [3, 8]) {
    const { header } = headerOf(chapter)
    assert.ok(header, `reglas/${chapter}: hero`)
    for (const token of ['from-brand-950 via-brand-900 to-brand-700', 'hero-glow', '-mx-4', 'sm:-mx-6', 'lg:ring-1']) {
      assert.ok(header.includes(token), `reglas/${chapter}: hero carries ${token} like the home hero`)
    }
    assert.match(
      header,
      /<h1 class="font-display text-4xl font-bold leading-\[1\.05\] text-balance sm:text-5xl">/,
      `reglas/${chapter}: h1 matches the home scale`,
    )
    assert.match(header, /font-display text-3xl font-bold leading-none text-white/, `reglas/${chapter}: stat figures`)
    assert.match(header, /h-10 w-px bg-white\/15/, `reglas/${chapter}: hairlines between stats`)
  }

  const regla8 = textOf(headerOf(8).header)
  for (const fragment of ['11', 'Párrafos', '17', 'Directrices', '128', 'Preguntas que la citan']) {
    assert.ok(regla8.includes(fragment), `regla 8 hero shows ${fragment}`)
  }
  const regla12 = textOf(headerOf(12).header)
  assert.ok(regla12.includes('2') && regla12.includes('Párrafos'), 'regla 12 paragraphs')
  assert.ok(regla12.includes('33') && regla12.includes('Preguntas que la citan'), 'regla 12 citing questions')
  assert.ok(!regla12.includes('Directrices'), 'a chapter without guidelines drops the empty stat')

  const ball = built.pages.find((candidate) => candidate.route === '/reglas/3/')
  assert.ok(!ball.html.includes('from-brand-600 to-brand-500'), 'no gradient button on a reading page')
  assert.ok(ball.html.includes('>Preguntas del balón</a>'), 'de + el contracts to del')
  assert.ok(!ball.html.includes('Preguntas de El balón'), 'no "de El" leak')
  const time = built.pages.find((candidate) => candidate.route === '/reglas/2/')
  assert.ok(
    time.html.includes('>Preguntas de tiempo de juego, señal final y tiempo muerto</a>'),
    'sentence case after the preposition',
  )
})

test('rule summaries read as an index, not as prose', () => {
  const page = built.pages.find((candidate) => candidate.route === '/reglas/8/')
  const section =
    page.html.match(/<section[^>]*aria-labelledby="en-resumen"[^>]*>[\s\S]*?<\/section>/)?.[0] || ''
  assert.ok(section, 'summary section')
  assert.ok(section.includes('max-w-[70ch]'), 'the summary shares the reading measure')
  const headingClass = (id) => page.html.match(new RegExp(`<h2 id="${id}" class="([^"]+)"`))?.[1]
  assert.equal(headingClass('en-resumen'), headingClass('directrices'), 'same level as the section headings')
  assert.equal(headingClass('en-resumen'), headingClass('preguntas-por-tema'), 'same size as the other sections')
  const links = [...section.matchAll(/<a class="([^"]+)" href="([^"]+)"/g)]
  assert.ok(links.length >= 3, 'references are links')
  for (const [, className, href] of links) {
    assert.match(className, /\brounded\b/, 'references render as pills')
    assert.doesNotMatch(className, /\bunderline\b/, 'no underlined link inside the sentence')
    assert.ok(href.startsWith('/reglas/8/#'), 'still jumps to the paragraph')
  }
  assert.match(section, /<ol class="[^"]*list-decimal[^"]*marker:/, 'numbers styled as a list marker')
})

test('every generated page and the 404 share the rule hero shape', () => {
  const heroOf = (html) => html.match(/<header[^>]*bg-gradient-to-br[\s\S]*?<\/header>/)?.[0] || ''
  const notFoundHtml = buildNotFound({ site, shell, data, rules, pages: built.pages })
  const all = [...built.pages, { route: '/404.html', html: notFoundHtml }]
  for (const page of all) {
    const hero = heroOf(page.html)
    assert.ok(hero, `${page.route}: hero`)
    const opening = hero.slice(0, hero.indexOf('>'))
    for (const token of [
      'from-brand-950 via-brand-900 to-brand-700',
      '-mx-4',
      'sm:-mx-6',
      'lg:ring-1',
      'lg:ring-white/10',
    ]) {
      assert.ok(opening.includes(token), `${page.route}: hero carries ${token}`)
    }
    assert.ok(hero.includes('class="hero-glow'), `${page.route}: hero carries the glow layer`)
    assert.ok(!opening.includes('rounded-md'), `${page.route}: the hero is square, not a card`)
    assert.ok(!opening.includes('p-6 sm:p-8'), `${page.route}: no card padding left`)
    assert.match(
      hero,
      /<h1 class="font-display text-4xl font-bold leading-\[1\.05\] text-balance sm:text-5xl">/,
      `${page.route}: h1 at the home scale`,
    )
  }
})

test('hubs, topics and the 404 carry their counts in the hero stats', () => {
  const heroOf = (html) => html.match(/<header[^>]*bg-gradient-to-br[\s\S]*?<\/header>/)?.[0] || ''
  const statsText = (html) => {
    const hero = heroOf(html)
    const at = hero.indexOf('gap-x-8 gap-y-4 sm:gap-x-10')
    return at === -1 ? '' : textOf(hero.slice(at))
  }
  const pageAt = (route) => built.pages.find((page) => page.route === route).html
  const includesAll = (text, fragments, label) => {
    for (const fragment of fragments) assert.ok(text.includes(fragment), `${label}: shows ${fragment}`)
  }

  includesAll(statsText(pageAt('/temas/')), ['432', 'Preguntas', '19', 'Temas'], '/temas/')
  includesAll(statsText(pageAt('/reglas/')), ['144', 'Párrafos', '18', 'Reglas', '40', 'Directrices'], '/reglas/')
  includesAll(statsText(pageAt('/aclaraciones/')), ['8', 'Aclaraciones oficiales'], '/aclaraciones/')
  const topic = pageAt(topicRoute(data.topics.find((entry) => entry.id === '1')))
  includesAll(statsText(topic), ['4', 'Preguntas', '1', 'Regla citada'], 'topic 1')

  const notFound = buildNotFound({ site, shell, data, rules, pages: built.pages })
  includesAll(statsText(notFound), ['432', 'Preguntas', '19', 'Temas', '18', 'Reglas'], '404')

  // A page with nothing to count keeps the hero and drops the row, never 0s.
  assert.ok(heroOf(pageAt('/privacidad/')), 'legal keeps the hero')
  assert.equal(statsText(pageAt('/privacidad/')), '', 'legal shows no stats row')
  const bare = buildNotFound({ site, shell })
  assert.ok(heroOf(bare), 'bare 404 keeps the hero')
  assert.equal(statsText(bare), '', 'bare 404 shows no stats row')
})

test('rule search stays visible above the reading column', () => {
  const page = built.pages.find((candidate) => candidate.route === '/reglas/8/')
  const panelAt = page.html.indexOf('<section data-search')
  assert.ok(panelAt > 0, 'the rule keeps its search panel')
  assert.ok(!page.html.slice(0, panelAt).includes('<details'), 'the rule search is never hidden behind a toggle')
  assert.ok(
    panelAt < page.html.indexOf('lg:grid-cols-[14rem_minmax(0,1fr)]'),
    'the search panel sits above the reading column',
  )
  assert.ok(
    page.html.includes(
      '<label for="buscar-regla-8" class="block font-display text-sm font-semibold leading-6 text-ink dark:text-slate-100">Buscar en la regla 8</label>',
    ),
    'the field keeps its visible label',
  )
})

test('rule articles name the rule the way the heading does', () => {
  for (const chapter of [1, 8, 12, 18]) {
    const page = built.pages.find((candidate) => candidate.route === `/reglas/${chapter}/`)
    const article = jsonLdByType(page, 'Article')
    const heading = textOf(page.html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1] || '')
    assert.equal(article.headline, heading, `reglas/${chapter}: headline matches the h1`)
  }
})

test('the home main element links the study sections', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'))
  for (const route of ['/temas/', '/reglas/', '/aclaraciones/']) {
    assert.ok(main.includes(`href="${route}"`), `the home main links ${route}`)
  }
  assert.match(main, /aria-label="Contenido de estudio"/, 'the links travel in a labelled nav')
})

test('no topic or rule page is left without inbound links from other pages', () => {
  // The test shell carries no site footer, so only links inside the generated
  // bodies count: a page reachable through chrome alone is not reachable here.
  const detail = built.pages.filter(
    (page) => page.route.startsWith('/temas/preguntas/') || /^\/reglas\/\d+\/$/.test(page.route),
  )
  const sources = new Map(detail.map((page) => [page.route, new Set()]))
  for (const page of built.pages) {
    for (const href of hrefsIn(page.html)) {
      if (sources.has(href)) sources.get(href).add(page.route)
    }
  }
  for (const [route, from] of sources) {
    assert.ok(from.size >= 2, `${route} is linked from ${from.size} page${from.size === 1 ? '' : 's'}`)
  }
})
