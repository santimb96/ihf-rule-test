import fs from 'node:fs'
import { defineConfig } from 'vite'
import { buildPages, buildSearchIndex } from './seo/pages.mjs'

const VIRTUAL_ID = 'virtual:ihf-catalogue-meta'
const RESOLVED_ID = `\0${VIRTUAL_ID}`

const LATIN_SUBSETS = [
  /(^|\/)inter-latin-wght-normal-[^/]+\.woff2$/,
  /(^|\/)fraunces-latin-standard-normal-[^/]+\.woff2$/,
]

// The PDF and the two catalogues are linked by relative URL at runtime, so the
// build ships the folders verbatim instead of fingerprinting them.
const copyAssetsAndDocs = () => ({
  name: 'copy-assets-and-docs',
  closeBundle () {
    if (fs.existsSync('assets')) {
      fs.cpSync('assets', 'dist/assets', { recursive: true })
      // The hero screenshot is imported by index.html, so Vite already emits a
      // hashed copy; the verbatim folder would ship it twice.
      fs.rmSync('dist/assets/screenshots', { recursive: true, force: true })
    }
    if (fs.existsSync('documents')) {
      fs.cpSync('documents', 'dist/documents', { recursive: true })
    }
  },
})

// Font files are only discovered after the CSS applies, three levels deep.
// Hashed names exist once the bundle is emitted, so the preload links are
// injected into the generated HTML at that point. Latin only: it covers the
// Spanish accents and every other subset would be dead weight.
const preloadCriticalFonts = () => ({
  name: 'preload-critical-fonts',
  apply: 'build',
  generateBundle: {
    order: 'post',
    handler (_options, bundle) {
      const fonts = Object.keys(bundle)
        .filter((file) => LATIN_SUBSETS.some((pattern) => pattern.test(file)))
        .sort()
      if (!fonts.length) return
      const links = fonts
        .map((file) => `  <link rel="preload" as="font" type="font/woff2" crossorigin href="/${file}">`)
        .join('\n')
      Object.keys(bundle).forEach((file) => {
        const asset = bundle[file]
        if (!file.endsWith('.html') || !asset || asset.type !== 'asset') return
        asset.source = String(asset.source).replace('</head>', `${links}\n</head>`)
      })
    },
  },
})

// The setup screen needs the labels and per-topic counts, while the 330 KB
// question dataset can wait for the first test. Deriving the small module from
// data/questions.js at build time keeps both from drifting.
const catalogueMeta = () => ({
  name: 'ihf-catalogue-meta',
  resolveId (id) {
    return id === VIRTUAL_ID ? RESOLVED_ID : null
  },
  // Watched from buildStart, not load: in Vite 8 a load-context addWatchFile
  // registers the path as an added import, and "data/questions.js" is not a
  // resolvable specifier, so the next re-transform of this module fails.
  buildStart () {
    this.addWatchFile('data/questions.js')
  },
  load (id) {
    if (id !== RESOLVED_ID) return null
    const sandbox = {}
    new Function('globalThis', fs.readFileSync('data/questions.js', 'utf8'))(sandbox)
    const data = sandbox.IHF_DATA
    const counts = {}
    data.topics.forEach((topic) => {
      counts[topic.id] = 0
    })
    data.questions.forEach((question) => {
      counts[question.topic] = (counts[question.topic] || 0) + 1
    })
    return [
      `export const meta = ${JSON.stringify(data.meta)}`,
      `export const topics = ${JSON.stringify(data.topics)}`,
      `export const counts = ${JSON.stringify(counts)}`,
    ].join('\n')
  },
  configureServer (server) {
    server.watcher.on('change', (file) => {
      if (file.replace(/\\/g, '/').endsWith('data/questions.js')) {
        const mod = server.moduleGraph.getModuleById(RESOLVED_ID)
        if (mod) server.moduleGraph.invalidateModule(mod)
      }
    })
  },
})

// The generated study pages only exist in dist/ after a build, so `pnpm dev`
// used to answer /temas/ and /reglas/12 with the app shell: the SPA fallback
// served index.html at a nested path, where its relative stylesheet and script
// URLs no longer resolve. This middleware serves the same pages from memory
// (same builders as the build) so the pages can be reviewed on the dev server.
const seoPagesDev = () => {
  let pages = null
  let indexes = null

  const readDataset = (file, key) => {
    const sandbox = {}
    new Function('globalThis', fs.readFileSync(file, 'utf8'))(sandbox)
    return sandbox[key]
  }

  const absolutize = (html) =>
    html.replace(/(href|src)="(?!https?:|\/|#|mailto:|tel:)([^"]*)"/g, (_, attribute, url) => {
      return `${attribute}="/${url}"`
    })

  const build = () => {
    const data = readDataset('data/questions.js', 'IHF_DATA')
    const rules = readDataset('data/rules.js', 'IHF_RULES')
    globalThis.IHF_DATA = data
    globalThis.IHF_RULES = rules

    const indexHtml = fs.readFileSync('index.html', 'utf8')
    const canonical = indexHtml.match(/<link rel="canonical" href="([^"]+)">/)[1]
    const ogImage = indexHtml.match(/<meta property="og:image" content="([^"]+)">/)[1]
    const icon = absolutize(indexHtml.match(/<link rel="icon"[^>]*>/)[0])
    const header = absolutize(indexHtml.match(/<header[\s\S]*?<\/header>/)[0])
    const footer = absolutize(indexHtml.match(/<footer[\s\S]*?<\/footer>/)[0])

    // In dev the sheets are the source entries and Vite compiles them on
    // request; the app bundle stays out, these pages are static by design.
    const head = [
      `  ${icon}`,
      '  <link rel="stylesheet" href="/styles/main.css">',
      '  <link rel="stylesheet" href="/styles/styles.css">',
      '  <script type="module" src="/@vite/client"></script>',
    ].join('\n')

    const built = buildPages({
      data,
      rules,
      site: new URL(canonical).origin,
      shell: { head, header, footer, ogImage },
    })

    pages = new Map(built.pages.map((page) => [page.route, page.html]))
    indexes = buildSearchIndex({ data, rules })
  }

  return {
    name: 'seo-pages-dev',
    apply: 'serve',
    configureServer (server) {
      server.watcher.on('change', (file) => {
        const name = file.replace(/\\/g, '/')
        if (/data\/(questions|rules)\.js$/.test(name) || /(^|\/)(index\.html|seo\/)/.test(name)) {
          pages = null
          indexes = null
        }
      })

      server.middlewares.use((req, res, next) => {
        const { pathname } = new URL(req.url, 'http://localhost')

        // The study pages fetch these indexes on first focus. Without this the
        // SPA fallback answered /search/*.json with index.html and the field
        // showed "No se pudo cargar el buscador".
        const indexMatch = pathname.match(/^\/search\/(reglas|aclaraciones|preguntas)\.json$/)
        if (indexMatch) {
          if (!indexes) build()
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify(indexes[indexMatch[1]]))
          return
        }

        if (!/^\/(temas|reglas|aclaraciones)(\/|$)/.test(pathname)) return next()

        // Directory-style URLs: /reglas/12 redirects to /reglas/12/ so relative
        // URLs inside the page cannot resolve against the wrong directory.
        if (!pathname.endsWith('/')) {
          res.statusCode = 301
          res.setHeader('Location', `${pathname}/`)
          res.end()
          return
        }

        if (!pages) build()
        const html = pages.get(pathname)
        if (!html) return next()

        res.setHeader('Content-Type', 'text/html; charset=utf-8')
        res.end(html)
      })
    },
  }
}

// Tailwind reads `tailwind.config.js` once per dev process. A change there (a
// new font, a new token) kept being served as the old compiled utility until
// someone restarted Vite by hand, which is how the display face looked stale in
// dev while the built page was fine. Restart the server when the config moves.
const restartOnTailwindConfig = () => ({
  name: 'restart-on-tailwind-config',
  configureServer (server) {
    server.watcher.add('tailwind.config.js')
    server.watcher.on('change', (file) => {
      if (file.replace(/\\/g, '/').endsWith('tailwind.config.js')) server.restart()
    })
  },
})

export default defineConfig({
  plugins: [copyAssetsAndDocs(), preloadCriticalFonts(), catalogueMeta(), seoPagesDev(), restartOnTailwindConfig()],
})
