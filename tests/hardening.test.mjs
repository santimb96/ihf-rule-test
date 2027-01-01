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

test('numeric labels use the home screen display face', () => {
  const css = read('styles/styles.css')
  assert.match(css, /\.tabular-nums\s*\{[^}]*font-family:\s*'Google Sans Flex'/)
  for (const file of ['scripts/custom-test.js', 'scripts/screens/setup.js', 'scripts/hint.js']) {
    assert.ok(!read(file).includes('font-mono'), `${file}: no monospace numeric labels`)
  }
})

test('old topic URLs redirect permanently to /temas/preguntas/', () => {
  const toml = read('netlify.toml')
  assert.match(
    toml,
    /from = "\/temas\/:slug"[\s\S]*?to = "\/temas\/preguntas\/:slug\/"[\s\S]*?status = 301/,
    'Netlify redirects the old topic path with a 301',
  )
  const vercel = JSON.parse(read('vercel.json'))
  assert.ok(
    vercel.redirects.some(
      (rule) =>
        rule.source === '/temas/:slug' &&
        rule.destination === '/temas/preguntas/:slug/' &&
        rule.permanent === true,
    ),
    'Vercel redirects the old topic path with a 301',
  )
})

test('netlify caches fingerprinted assets immutably, and only those', () => {
  const toml = read('netlify.toml')
  const blocks = toml.split('[[headers]]').slice(1)
  const immutable = blocks.filter((block) => /max-age=31536000, immutable/.test(block))
  assert.equal(immutable.length, 1, 'a single immutable rule')
  assert.match(immutable[0], /for = "\/assets\/h\/\*"/, 'the rule covers the hashed bundle directory only')
  // The copied folders (icons, og-image, PDF logos) keep stable names: a
  // year-long cache would serve a replaced file from every browser's cache.
  assert.ok(!blocks.some((block) => /for = "\/assets\/\*"/.test(block)), 'stable-name assets are never immutable')
  assert.match(read('vite.config.js'), /assetsDir: 'assets\/h'/, 'vite writes its hashed bundle to the covered directory')
})

test('the home page advertises the discovery files it publishes', () => {
  const toml = read('netlify.toml')
  const blocks = toml.split('[[headers]]').slice(1)
  const home = blocks.find((block) => /for = "\/"/.test(block))
  assert.ok(home, 'netlify.toml declares a header block for the home page')
  assert.match(
    home,
    /Link = '<\/sitemap\.xml>; rel="sitemap", <\/llms\.txt>; rel="describedby"; type="text\/plain"'/,
    'the home page points tools at its machine-readable files',
  )

  // The Link header must never advertise a path the build does not write.
  // Only writeFileSync targets count: a bare string literal could be an error
  // message and would satisfy a substring check.
  const written = new Set(
    [...read('seo/build.mjs').matchAll(/writeFileSync\(\s*path\.join\(\s*dist\s*,\s*'([^']+)'/g)].map(([, file]) => file),
  )
  for (const [, file] of home.matchAll(/<\/([^>]+)>/g)) {
    assert.ok(written.has(file), `seo/build.mjs writes dist/${file}`)
  }
})

test('netlify sends the baseline security headers', () => {
  const toml = read('netlify.toml')
  for (const header of ['content-security-policy', 'x-content-type-options', 'referrer-policy', 'x-frame-options']) {
    assert.ok(toml.includes(header), `netlify.toml declares ${header}`)
  }
  // The in-app PDF viewer loads the official PDFs in an iframe of this same
  // origin. 'none' and DENY blocked that frame and left the dialog blank, so
  // the guard stays on but allows this origin only.
  assert.match(toml, /frame-ancestors 'self'/)
  assert.doesNotMatch(toml, /frame-ancestors 'none'/)
  assert.match(toml, /x-frame-options = "SAMEORIGIN"/)
  assert.doesNotMatch(toml, /x-frame-options = "DENY"/)
})

test('the frame guard lives in the /* block and stays same-origin only', () => {
  const toml = read('netlify.toml')
  const blocks = toml.split('[[headers]]').slice(1)
  const global = blocks.find((block) => block.includes('for = "/*"'))
  assert.ok(global, 'netlify.toml keeps the /* header block')
  assert.match(global, /frame-ancestors 'self'/)
  assert.match(global, /x-frame-options = "SAMEORIGIN"/)

  // A second block could widen the policy for the documents without touching
  // the global one, so every frame directive in the file must stay 'self'.
  const directives = toml.match(/frame-ancestors [^;"\n]*/g) ?? []
  assert.deepEqual(directives, ["frame-ancestors 'self'"])
})

test('the framed PDFs are served from this origin', () => {
  // 'self' only works while the documents stay same-origin: a CDN or a second
  // host here would break the modal again.
  assert.match(read('scripts/data.js'), /RULES_PDF = 'documents\/[^']+\.pdf'/)
  assert.doesNotMatch(read('scripts/data.js'), /RULES_PDF = 'https?:\/\//)
  assert.match(read('scripts/pdf-modal.js'), /el\('iframe', \{\s*src: url/)
})

test('the service worker ships and is registered in production only', () => {
  const sw = read('public/sw.js')
  assert.match(sw, /addEventListener\('fetch'/)
  assert.match(sw, /request.mode === 'navigate'/)
  const main = read('scripts/main.js')
  assert.match(main, /import\.meta\.env\?\.PROD/)
  assert.match(main, /serviceWorker\.register\('\/sw\.js'\)/)
})
