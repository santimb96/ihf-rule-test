// Offline mode for a study catalogue.
//
// Two layers share one cache:
// - the shell (four hub routes) is precached at install, so the app opens with
//   no signal even on a first offline visit;
// - the full catalogue is downloaded only when the reader asks for it, because
//   it is ~3 MB and most people open the site to check one answer.
//
// Navigation is network-first while there is signal, so a deploy is never
// hidden behind the cache, and cache-first when the device reports no
// connection, because on a plane waiting for a failed fetch on every tap is
// worse than reading stale HTML (the HTML carries its own asset hashes, so
// stale HTML would fall back to the shell only in the rare mid-deploy case).
const CACHE = 'ihf-v2'
const SHELL = ['/', '/temas/', '/reglas/', '/aclaraciones/', '/sw-manifest.json']
const MANIFEST = '/sw-manifest.json'
const VERSION_KEY = '/__manifest-version'
const BATCH = 6

const cacheable = (response) => response && response.ok && response.type !== 'opaque'

const store = async (request, response) => {
  if (!cacheable(response)) return
  const cache = await caches.open(CACHE)
  await cache.put(request, response)
}

// A page can be requested with or without its trailing slash; the cache is
// keyed by the exact URL, so both spellings are tried before giving up.
// `ignoreVary` matters: the static host answers with `Vary: Origin`, and a
// cached entry written from the worker does not carry the same Origin header
// the page sends, so every lookup would miss even though the URL is there.
const match = (request, options = {}) => caches.match(request, { ignoreVary: true, ...options })

const fromCache = async (request) => {
  const hit = await match(request)
  if (hit) return hit
  const url = new URL(request.url)
  // Versioned query strings and the two spellings of a directory route.
  const path = url.pathname
  for (const variant of [path, path.replace(/\/$/, ''), `${path.replace(/\/$/, '')}/`]) {
    const candidate = await match(new URL(variant || '/', url.origin).href)
    if (candidate) return candidate
  }
  return null
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  if (request.mode === 'navigate') {
    const offline = self.navigator && self.navigator.onLine === false
    if (offline) {
      event.respondWith(fromCache(request).then((hit) => hit || caches.match('/')))
      return
    }
    event.respondWith(
      fetch(request)
        .then((response) => {
          store(request, response.clone())
          return response
        })
        .catch(() => fromCache(request).then((hit) => hit || caches.match('/'))),
    )
    return
  }

  event.respondWith(
    fromCache(request).then((hit) => {
      if (hit) return hit
      return fetch(request).then((response) => {
        store(request, response.clone())
        return response
      })
    }),
  )
})

// --- download protocol ----------------------------------------------------

// The manifest changes with every deploy, so it is never trusted from the
// cache while there is a connection: a stale list points at hashed files that
// no longer exist and the download fails halfway. The cached copy is only the
// offline fallback.
const readManifest = async ({ fresh = false } = {}) => {
  const cache = await caches.open(CACHE)
  const cached = fresh ? null : await cache.match(MANIFEST)
  if (cached) return cached.json()
  const response = await fetch(MANIFEST, { cache: 'no-store' })
  if (!response.ok) throw new Error('manifest ' + response.status)
  await cache.put(MANIFEST, response.clone())
  return response.json()
}

const readVersion = async () => {
  const cache = await caches.open(CACHE)
  const hit = await cache.match(VERSION_KEY)
  return hit ? hit.text() : null
}

// One pass over the cache keys instead of a match per URL: with 101 URLs the
// per-URL loop took long enough to miss the page's reply timeout.
const countCached = async (urls) => {
  const cache = await caches.open(CACHE)
  const keys = new Set((await cache.keys()).map((request) => new URL(request.url).pathname))
  return urls.filter((url) => keys.has(new URL(url, self.location.origin).pathname)).length
}

const reply = (event, payload) => {
  if (event.source && event.source.postMessage) event.source.postMessage(payload)
}

const download = async (event, { documents = false, forced = false } = {}) => {
  const manifest = await readManifest({ fresh: true }).catch(() => readManifest())
  const urls = documents ? [...manifest.urls, ...manifest.documents] : manifest.urls
  const version = documents ? `${manifest.version}+docs` : manifest.version

  if (!forced && (await readVersion()) === version) {
    const cached = await countCached(urls)
    if (cached === urls.length) {
      reply(event, { type: 'ihf-offline:done', cached, total: urls.length, documents, reused: true })
      return
    }
  }

  const cache = await caches.open(CACHE)
  let done = 0
  let failed = 0

  for (let index = 0; index < urls.length; index += BATCH) {
    const slice = urls.slice(index, index + BATCH)
    await Promise.all(
      slice.map(async (url) => {
        try {
          const request = new Request(url, { cache: 'reload' })
          const response = await fetch(request)
          if (!cacheable(response)) {
            failed += 1
            return
          }
          await cache.put(url, response)
        } catch {
          failed += 1
        } finally {
          done += 1
          if (done % BATCH === 0) reply(event, { type: 'ihf-offline:progress', done, total: urls.length })
        }
      }),
    )
  }

  if (!failed) {
    await cache.put(VERSION_KEY, new Response(version))
    // A deploy renames every chunk: dropping the entries of the previous
    // version keeps the download from growing with dead files.
    const keep = new Set([...urls, MANIFEST, VERSION_KEY].map((url) => new URL(url, self.location.origin).pathname))
    for (const request of await cache.keys()) {
      if (!keep.has(new URL(request.url).pathname)) await cache.delete(request)
    }
  }
  reply(event, { type: 'ihf-offline:progress', done: urls.length, total: urls.length })
  reply(event, { type: 'ihf-offline:done', cached: urls.length - failed, total: urls.length, failed, documents })
}

const status = async (event) => {
  const manifest = await readManifest({ fresh: self.navigator && self.navigator.onLine !== false }).catch(() => readManifest())
  const version = await readVersion()
  const cached = await countCached(manifest.urls)
  // The shell is precached from the first visit, so a handful of entries means
  // "not downloaded yet", not "half broken".
  const started = Boolean(version)
  const status = cached === manifest.urls.length ? 'ready' : started ? 'partial' : 'missing'
  reply(event, {
    type: 'ihf-offline:status',
    status,
    cached,
    total: manifest.urls.length,
    bytes: manifest.bytes,
    documents: manifest.documents.length,
    documentsBytes: manifest.documentsBytes,
    version: manifest.version,
    stored: version,
    withDocuments: Boolean(version && version.endsWith('+docs')),
  })
}

self.addEventListener('message', (event) => {
  const data = event.data || {}
  if (!String(data.type || '').startsWith('ihf-offline:')) return

  if (data.type === 'ihf-offline:download') {
    event.waitUntil(
      download(event, data).catch((error) =>
        reply(event, { type: 'ihf-offline:error', message: String(error && error.message).slice(0, 120) }),
      ),
    )
    return
  }

  if (data.type === 'ihf-offline:status') {
    event.waitUntil(status(event).catch(() => reply(event, { type: 'ihf-offline:error', message: 'status' })))
  }
})
