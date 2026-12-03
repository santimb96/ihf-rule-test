import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chips, configureCatalogue } from '../scripts/data.js'

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')

const sandbox = {}
new Function('globalThis', read('data/questions.js'))(sandbox)
configureCatalogue(sandbox.IHF_DATA)

test('the official annotation tags never become rule chips', () => {
  const question = { id: '9.6', rules: '9:1, comment', topic: '9' }
  const labels = chips(question).map((chip) => chip.label)
  assert.deepEqual(labels, ['Regla 9:1'])
})

test('annotation tags are dropped from every real question', () => {
  const annotated = sandbox.IHF_DATA.questions.filter((question) => /,?\s*(comments?|notes?)\s*$/i.test(question.rules))
  assert.ok(annotated.length >= 5, 'the dataset keeps its official annotations')
  for (const question of annotated) {
    for (const chip of chips(question)) {
      assert.doesNotMatch(chip.label, /notes?$|comments?$/i, `${question.id} ships ${chip.label}`)
    }
  }
})

test('netlify caches fingerprinted assets immutably', () => {
  const toml = read('netlify.toml')
  assert.match(toml, /for = "\/assets\/\*"/)
  assert.match(toml, /max-age=31536000, immutable/)
})

test('netlify sends the baseline security headers', () => {
  const toml = read('netlify.toml')
  for (const header of ['content-security-policy', 'x-content-type-options', 'referrer-policy', 'x-frame-options']) {
    assert.ok(toml.includes(header), `netlify.toml declares ${header}`)
  }
  assert.match(toml, /frame-ancestors 'none'/)
})

test('the service worker ships and is registered in production only', () => {
  const sw = read('public/sw.js')
  assert.match(sw, /addEventListener\('fetch'/)
  assert.match(sw, /request.mode === 'navigate'/)
  const main = read('scripts/main.js')
  assert.match(main, /import\.meta\.env\?\.PROD/)
  assert.match(main, /serviceWorker\.register\('\/sw\.js'\)/)
})
