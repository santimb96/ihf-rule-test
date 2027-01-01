/**
 * Generates the static catalogue pages after `vite build`.
 *
 * Why after the build: the header, footer, hashed stylesheet and font preloads
 * only exist in their final form in `dist/index.html`. Reading them from there
 * keeps the generated pages on the same design and the same fingerprints as the
 * app, without copying markup or asset names into this repository.
 *
 * Run directly with `pnpm seo:pages` (expects a previous `pnpm build`).
 */

import fs from 'node:fs'
import path from 'node:path'
import { buildPages, buildNotFound, buildSearchIndex } from './pages.mjs'
import { buildManifest } from './offline.mjs'
import { buildLlmsTxt, buildSecurityTxt } from './discovery.mjs'
import { pageLastmods } from './lastmod.mjs'

const root = process.cwd()
const dist = path.join(root, 'dist')
const indexPath = path.join(dist, 'index.html')

// The datasets assign to their `globalThis` argument, the same trick
// vite.config.js uses to derive the catalogue meta at build time.
const readDataset = (file, key) => {
  const sandbox = {}
  new Function('globalThis', fs.readFileSync(path.join(root, file), 'utf8'))(sandbox)
  return sandbox[key]
}

const matchOne = (html, pattern, what) => {
  const match = html.match(pattern)
  if (!match) throw new Error(`could not find ${what} in dist/index.html`)
  return match[1]
}

if (!fs.existsSync(indexPath)) {
  throw new Error('dist/index.html not found; run `pnpm build` (or `vite build`) first')
}

const data = readDataset('data/questions.js', 'IHF_DATA')
const rules = readDataset('data/rules.js', 'IHF_RULES')
globalThis.IHF_DATA = data
globalThis.IHF_RULES = rules

const indexHtml = fs.readFileSync(indexPath, 'utf8')
const canonical = matchOne(indexHtml, /<link rel="canonical" href="([^"]+)">/, 'the canonical URL')
const site = new URL(canonical).origin
const ogImage = matchOne(indexHtml, /<meta property="og:image" content="([^"]+)">/, 'the Open Graph image')

// Only the assets every page needs: the icon, the stylesheet and the font
// preloads. The home page image preload and the app bundle stay on the home
// page, where they belong.
const head = [
  ...indexHtml.matchAll(/<link rel="(?:icon|stylesheet|preload)"[^>]*>/g),
]
  .map((match) => match[0])
  .filter((tag) => /rel="icon"|rel="stylesheet"|as="font"/.test(tag))
  .filter((tag, position, tags) => tags.indexOf(tag) === position)
  .join('\n  ')

// Relative URLs inside the shared footer (`documents/...`) resolve against the
// current directory, which is wrong from `/temas/preguntas/<slug>/`. Make them root-based.
const absolutize = (html) =>
  html.replace(/(href|src)="(?!https?:|\/|#|mailto:|tel:)([^"]*)"/g, (_, attribute, url) => {
    return `${attribute}="/${url}"`
  })

const header = absolutize(matchOne(indexHtml, /(<header[\s\S]*?<\/header>)/, 'the header'))
const footer = absolutize(matchOne(indexHtml, /(<footer[\s\S]*?<\/footer>)/, 'the footer'))

const { pages, sitemap } = buildPages({
  data,
  rules,
  site,
  shell: { head, header, footer, ogImage },
  lastmod: pageLastmods({ cwd: root, data, rules }),
})

for (const page of pages) {
  const file = path.join(dist, page.route.replace(/^\//, ''), 'index.html')
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, page.html)
}

fs.writeFileSync(path.join(dist, 'sitemap.xml'), sitemap)

// Netlify answers unknown routes with this file, so the 404 keeps the site
// chrome instead of falling back to the platform's generic page. It gets the
// same datasets and page list the sitemap was built from: the directory and
// the route suggestions come from them, never from a hand-kept list.
fs.writeFileSync(
  path.join(dist, '404.html'),
  buildNotFound({ site, shell: { head, header, footer, ogImage }, data, rules, pages }),
)

// One index per section: each hub fetches only its own file, and only after the
// reader focuses the field, so the search never sits on the critical path.
const search = buildSearchIndex({ data, rules })
const searchDir = path.join(dist, 'search')
fs.mkdirSync(searchDir, { recursive: true })
for (const [section, entries] of Object.entries(search)) {
  fs.writeFileSync(path.join(searchDir, `${section}.json`), JSON.stringify(entries))
}

const urls = pages.length + 1

// The offline download needs the exact list, hashes included, so it is built
// after every file exists. `sw.js` reads it at runtime; the PDFs stay apart.
const distFiles = fs
  .readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => {
    const full = path.join(entry.parentPath ?? entry.path, entry.name)
    return {
      path: path.relative(dist, full).split(path.sep).join('/'),
      size: fs.statSync(full).size,
    }
  })
  // The page routes already cover every index.html, and a mistyped route falls
  // back to the home page offline, so neither belongs in the download twice.
  .filter(
    (file) =>
      file.path !== 'sw.js' &&
      file.path !== 'sw-manifest.json' &&
      file.path !== '404.html' &&
      !file.path.endsWith('index.html'),
  )

const manifest = buildManifest({
  routes: pages.map((page) => page.route),
  files: distFiles,
})
fs.writeFileSync(path.join(dist, 'sw-manifest.json'), JSON.stringify(manifest))

// Machine-only files land last: they are for crawlers, so they stay out of the
// offline download whose manifest was just measured.
fs.writeFileSync(path.join(dist, 'llms.txt'), buildLlmsTxt({ site, home: { route: '/', html: indexHtml }, pages }))

const securityTxt = buildSecurityTxt({ site })
fs.mkdirSync(path.join(dist, '.well-known'), { recursive: true })
fs.writeFileSync(path.join(dist, '.well-known', 'security.txt'), securityTxt)
// RFC 9116 keeps the root copy for legacy consumers, and it survives a deploy
// that drops dot-directories on the way to the host.
fs.writeFileSync(path.join(dist, 'security.txt'), securityTxt)

console.log(
  `seo: ${pages.length} pages written, ${urls} URLs in sitemap.xml, ${Object.values(search).flat().length} search entries, ${manifest.urls.length} offline URLs, llms.txt + security.txt`,
)
