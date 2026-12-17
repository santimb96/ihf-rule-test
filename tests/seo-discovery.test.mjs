/**
 * The two machine readers this site publishes for: the AI crawlers that ignore
 * `llms.txt` today but may not tomorrow, and the people who report a security
 * problem. Both files are generated, so both are pinned here.
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildPages } from '../seo/pages.mjs'
import { buildLlmsTxt, buildSecurityTxt } from '../seo/discovery.mjs'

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
const home = { route: '/', html: readFileSync(new URL('../index.html', import.meta.url), 'utf8') }

const linksOf = (text) => [...text.matchAll(/^- \[([^\]]+)\]\(([^)]+)\): (.+)$/gm)]

test('llms.txt opens with a title, a summary and no markup', () => {
  const text = buildLlmsTxt({ site, home, pages: built.pages })

  assert.match(text, /^# Reglas de balonmano/)
  assert.match(text, /\n> \S/, 'a blockquote summary follows the title')
  assert.ok(!/<[a-z][^>]*>/i.test(text), 'llms.txt is prose, never HTML')
  assert.ok(!text.includes('undefined'), 'no template placeholder leaked')
  assert.ok(!/\/(Users|home|private)\//.test(text), 'no filesystem path leaked')
  assert.ok(text.endsWith('\n'), 'the file ends with a newline')
})

test('llms.txt quotes the home description instead of repeating the catalogue count', () => {
  const text = buildLlmsTxt({ site, home, pages: built.pages })
  const description = home.html.match(/<meta name="description" content="([^"]+)">/)?.[1]
  const summary = text.match(/\n> (.+)\n/)?.[1]

  assert.ok(description, 'the home page has a description')
  assert.equal(summary, description, 'the blockquote is the home description verbatim')
  assert.ok(!/«432»/.test(text))
})

test('llms.txt groups the five sections in reading order', () => {
  const text = buildLlmsTxt({ site, home, pages: built.pages })
  const headings = [...text.matchAll(/^## (.+)$/gm)].map((match) => match[1])

  assert.deepEqual(headings, [
    'El test',
    'Temas del catálogo',
    'Reglas de Juego',
    'Aclaraciones',
    'Información legal',
  ])
})

test('llms.txt links every page once, from the top of the site', () => {
  const text = buildLlmsTxt({ site, home, pages: built.pages })
  const links = linksOf(text)

  assert.equal(links.length, built.pages.length + 1, 'the home page plus every generated route')
  const urls = links.map(([, , url]) => url)
  assert.equal(new Set(urls).size, urls.length, 'no duplicate links')

  for (const page of built.pages) {
    const url = `${site}${page.route}`
    assert.equal(text.split(`](${url})`).length - 1, 1, `${page.route} appears once`)
  }

  for (const [, title, url, description] of links) {
    assert.match(url, /^https:\/\/reglasbalonmano\.com\//, `${url}: absolute`)
    assert.ok(title.length > 0, `${url}: has a title`)
    assert.ok(description.length > 20 && description.length <= 160, `${url}: has a description`)
    assert.ok(!title.includes('undefined'), `${url}: clean title`)
  }
})

test('llms.txt labels rules and topics without the site suffix', () => {
  const text = buildLlmsTxt({ site, home, pages: built.pages })
  const links = linksOf(text)

  const topic = links.find(([, , url]) => url.endsWith('/temas/preguntas/1-el-terreno-de-juego/'))
  assert.equal(topic[1], 'El terreno de juego')

  const chapter = links.find(([, , url]) => url.endsWith('/reglas/1/'))
  assert.equal(chapter[1], 'Regla 1')
})

test('llms.txt keeps the whole topic name when the title clips it', () => {
  const text = buildLlmsTxt({ site, home, pages: built.pages })
  const labels = linksOf(text).map(([, label]) => label)
  const long = data.topics.filter((topic) => topic.label.length > 44)

  assert.ok(long.length > 0, 'the catalogue has topics long enough to be clipped')
  for (const topic of long) {
    assert.ok(labels.includes(topic.label), `${topic.label} is not clipped`)
  }
  assert.ok(!labels.some((label) => label.endsWith('…')), 'no entry ends in an ellipsis')
})

test('security.txt follows RFC 9116 and never ships an expired Expires', () => {
  const now = new Date('2026-12-06T00:00:00.000Z')
  const text = buildSecurityTxt({ site, now })

  const contact = text.match(/^Contact: (.+)$/m)?.[1]
  assert.ok(contact, 'Contact is mandatory')
  assert.match(contact, /^https:\/\//, 'a URL contact keeps the address out of scrapers')

  const expires = text.match(/^Expires: (.+)$/m)?.[1]
  assert.ok(expires, 'Expires is mandatory')
  assert.match(expires, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/, 'ISO 8601 UTC')
  assert.ok(new Date(expires) > now, 'Expires is in the future')
  assert.ok(
    new Date(expires).getTime() - now.getTime() <= 366 * 24 * 60 * 60 * 1000,
    'RFC 9116 recommends less than a year',
  )

  assert.match(text, /^Preferred-Languages: es, en$/m)
  assert.match(text, /^Canonical: https:\/\/reglasbalonmano\.com\/\.well-known\/security\.txt$/m)
  assert.equal((text.match(/^Contact: /gm) || []).length, 1, 'one contact, not a block')
  assert.ok(!text.includes('undefined'))
})

test('security.txt slides its Expires forward with the build', () => {
  const early = buildSecurityTxt({ site, now: new Date('2026-01-01T00:00:00.000Z') })
  const late = buildSecurityTxt({ site, now: new Date('2027-01-01T00:00:00.000Z') })
  const expiresOf = (text) => new Date(text.match(/^Expires: (.+)$/m)[1])

  assert.ok(expiresOf(late) > expiresOf(early), 'a later build never ships an earlier expiry')
  assert.equal(expiresOf(early).getUTCFullYear(), 2026)
  assert.equal(expiresOf(late).getUTCFullYear(), 2027)
})

// --- robots.txt ---------------------------------------------------------

const robots = readFileSync(new URL('../public/robots.txt', import.meta.url), 'utf8')

const robotsGroups = () =>
  robots
    .split(/\n{2,}/)
    .map((block) =>
      block
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith('#')),
    )
    .filter((lines) => lines.some((line) => /^user-agent:/i.test(line)))
    .map((lines) => ({
      agents: lines
        .filter((line) => /^user-agent:/i.test(line))
        .map((line) => line.slice(line.indexOf(':') + 1).trim()),
      rules: lines.filter((line) => /^(allow|disallow):/i.test(line)),
    }))

test('robots.txt keeps the crawl policy that already works', () => {
  assert.match(robots, /^User-agent: \*$/m)
  assert.match(robots, /^Disallow: \/search\/$/m)
  assert.match(robots, /^Sitemap: https:\/\/reglasbalonmano\.com\/sitemap\.xml$/m)
  assert.ok(!/^Disallow: \/$/m.test(robots), 'the site is never closed to crawlers')
})

test('robots.txt names the AI crawlers instead of letting them guess', () => {
  const agents = robotsGroups().flatMap((group) => group.agents)
  const documented = [
    'GPTBot',
    'OAI-SearchBot',
    'ChatGPT-User',
    'ClaudeBot',
    'Claude-SearchBot',
    'Claude-User',
    'PerplexityBot',
    'Perplexity-User',
    'Google-Extended',
    'Applebot-Extended',
    'CCBot',
    'Meta-ExternalAgent',
  ]

  for (const agent of documented) {
    assert.ok(agents.includes(agent), `${agent} is declared, not inherited from the wildcard`)
  }
  assert.equal(new Set(agents).size, agents.length, 'no agent is declared twice')
})

test('every robots.txt group carries the same policy', () => {
  const groups = robotsGroups()
  assert.ok(groups.length > 1)

  for (const group of groups) {
    const agent = group.agents.join(', ')
    assert.ok(group.rules.includes('Allow: /'), `${agent}: allows the site`)
    assert.ok(group.rules.includes('Disallow: /search/'), `${agent}: keeps the search out`)
    assert.ok(!group.rules.includes('Disallow: /'), `${agent}: never blocks the site`)
    assert.ok(
      group.rules.every((rule) => /^(Allow: \/$|Disallow: \/search\/$)/.test(rule)),
      `${agent}: only the shared policy, no stray rule`,
    )
  }
})

test('robots.txt explains its own choices', () => {
  assert.match(robots, /^# Crawl policy/, 'the file says why the groups exist')
  assert.match(robots, /llms\.txt/, 'it points at the other discovery file')
})
