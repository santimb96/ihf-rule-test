/**
 * `lastmod` has one job: move when the page bytes move. The dataset metadata
 * cannot do that — it stamps the extractor's run date — so the sitemap asks Git
 * when each input last changed and falls back to the dataset dates when the build
 * has no history to read (a tarball deploy, a shallow clone).
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildPages } from '../seo/pages.mjs'
import { contentDates, latestDate, pageLastmods } from '../seo/lastmod.mjs'

const root = new URL('..', import.meta.url).pathname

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

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

test('contentDates reads the last commit that touched an input', () => {
  const date = contentDates({ cwd: root, files: ['data/questions.js'], fallback: '2001-01-01' })
  assert.match(date, ISO_DAY)
  assert.notEqual(date, '2001-01-01', 'git answered instead of the fallback')
})

test('contentDates keeps the newest input, not the order of the list', () => {
  assert.equal(
    latestDate(['2026-11-08', null, '2026-12-06', '2026-11-30']),
    '2026-12-06',
    'the latest date wins regardless of position',
  )
  assert.equal(latestDate([null, null]), null)
})

test('contentDates falls back when an input has no history', () => {
  const date = contentDates({ cwd: root, files: ['never/committed.js'], fallback: '2001-01-01' })
  assert.equal(date, '2001-01-01')
})

test('contentDates falls back when there is no repository to read', () => {
  const outside = mkdtempSync(join(tmpdir(), 'ihf-lastmod-'))
  try {
    const date = contentDates({ cwd: outside, files: ['data/questions.js'], fallback: '2001-01-01' })
    assert.equal(date, '2001-01-01', 'a build without git still produces a date')
  } finally {
    rmSync(outside, { recursive: true, force: true })
  }
})

test('pageLastmods dates every group and lets git win over the dataset', () => {
  const lastmod = pageLastmods({ cwd: root, data, rules })

  for (const [group, value] of Object.entries(lastmod)) {
    assert.ok(ISO_DAY.test(value), `${group}: ${value} is not a day`)
  }
  assert.ok(lastmod.legal, 'legal pages get a date too, instead of the hand constant')

  // The meta description rewrite of 2026-12-06 touched every page and must be
  // visible here; the dataset dates are older than that commit.
  assert.ok(lastmod.topics >= '2026-12-06', `topics: ${lastmod.topics} predates the description rewrite`)
  assert.ok(lastmod.home >= '2026-12-06', `home: ${lastmod.home} predates the description rewrite`)
})

test('buildPages accepts the dates and writes them to the sitemap', () => {
  const overrides = {
    home: '2026-12-06',
    topics: '2026-12-04',
    rules: '2026-12-03',
    clarifications: '2026-12-02',
    legal: '2026-12-01',
  }
  const built = buildPages({ data, rules, site, shell, lastmod: overrides })
  const lastmodOf = (route) => built.pages.find((page) => page.route === route)?.lastmod

  assert.equal(lastmodOf('/temas/'), '2026-12-04')
  assert.equal(lastmodOf('/temas/preguntas/1-el-terreno-de-juego/'), '2026-12-04')
  assert.equal(lastmodOf('/reglas/'), '2026-12-03')
  assert.equal(lastmodOf('/reglas/1/'), '2026-12-03')
  assert.equal(lastmodOf('/aclaraciones/'), '2026-12-02')
  assert.equal(lastmodOf('/privacidad/'), '2026-12-01')
  assert.match(built.sitemap, /<loc>https:\/\/reglasbalonmano\.com\/<\/loc>\s*<lastmod>2026-12-06<\/lastmod>/)
})

test('buildPages keeps its dataset dates when nobody passes overrides', () => {
  const built = buildPages({ data, rules, site, shell })
  const lastmodOf = (route) => built.pages.find((page) => page.route === route)?.lastmod

  assert.equal(lastmodOf('/temas/preguntas/1-el-terreno-de-juego/'), data.meta.generated)
  assert.equal(lastmodOf('/reglas/1/'), rules.meta.generated)
  assert.match(built.sitemap, new RegExp(`<lastmod>${data.meta.generated}</lastmod>`))
})

test('every sitemap date is a real day that has already happened', () => {
  const built = buildPages({ data, rules, site, shell })
  const today = new Date().toISOString().slice(0, 10)
  const dates = [...built.sitemap.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((match) => match[1])

  assert.equal(dates.length, built.pages.length + 1)
  for (const date of dates) {
    assert.match(date, ISO_DAY, `${date} is not YYYY-MM-DD`)
    assert.ok(!Number.isNaN(Date.parse(date)), `${date} does not parse`)
    assert.ok(date <= today, `${date} is in the future: a lastmod that lies`)
  }
})
