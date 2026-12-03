import test from 'node:test'
import assert from 'node:assert/strict'
import { buildManifest, isAppAsset, isDocument, versionOf } from '../seo/offline.mjs'

const files = [
  { path: 'assets/index-abc.js', size: 100 },
  { path: 'assets/styles.css', size: 40 },
  { path: 'search/questions.json', size: 30 },
  { path: 'documents/catalogo.pdf', size: 1000 },
  { path: 'assets/index-abc.js.map', size: 200 },
  { path: 'icons/icon.png', size: 10 },
]

const routes = ['/temas/', '/reglas/1/']

test('the download never carries PDFs or source maps', () => {
  const manifest = buildManifest({ routes, files })
  assert.ok(manifest.urls.includes('/assets/index-abc.js'))
  assert.ok(manifest.urls.includes('/search/questions.json'))
  assert.ok(!manifest.urls.some((url) => url.endsWith('.pdf')))
  assert.ok(!manifest.urls.some((url) => url.endsWith('.map')))
})

test('the PDFs travel as a separate, opt-in list', () => {
  const manifest = buildManifest({ routes, files })
  assert.deepEqual(manifest.documents, ['/documents/catalogo.pdf'])
  assert.equal(manifest.documentsBytes, 1000)
})

test('routes, home and the manifest itself are always cached', () => {
  const manifest = buildManifest({ routes, files })
  for (const required of ['/', '/sw-manifest.json', '/temas/', '/reglas/1/']) {
    assert.ok(manifest.urls.includes(required), `missing ${required}`)
  }
})

test('duplicate routes do not duplicate the download', () => {
  const manifest = buildManifest({ routes: [...routes, '/temas/', '/'], files })
  assert.equal(new Set(manifest.urls).size, manifest.urls.length)
})

test('the size only counts what is downloaded', () => {
  const manifest = buildManifest({ routes, files })
  assert.equal(manifest.bytes, 180)
})

test('the version follows the content, not the order', () => {
  const one = versionOf(['/a', '/b'])
  const two = versionOf(['/b', '/a'])
  const three = versionOf(['/a', '/c'])
  assert.equal(one, two)
  assert.notEqual(one, three)
})

test('isAppAsset and isDocument classify by extension', () => {
  assert.equal(isAppAsset('assets/x.js'), true)
  assert.equal(isAppAsset('documents/x.pdf'), false)
  assert.equal(isAppAsset('assets/x.js.map'), false)
  assert.equal(isDocument('documents/x.pdf'), true)
  assert.equal(isDocument('assets/x.js'), false)
})
