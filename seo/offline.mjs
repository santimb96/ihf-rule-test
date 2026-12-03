/**
 * Builds the list the service worker precaches when the reader asks to study
 * without a connection.
 *
 * Why a manifest and not a list in `sw.js`: the assets carry content hashes
 * (`index-B4w2Q6Gs.js`), so the list only exists after `vite build`. Generating
 * it here keeps `sw.js` stable and lets the cache version follow the content.
 *
 * The PDFs stay out on purpose: they are 3.3 MB of official documents, not the
 * test, so they ship as an opt-in second step.
 */

// Everything that makes the catalogue work: generated pages, the app bundle,
// fonts, images and the search indexes. Excludes PDFs and source maps.
export const isAppAsset = (file) =>
  !file.endsWith('.pdf') &&
  !file.endsWith('.map') &&
  !file.endsWith('.DS_Store') &&
  file !== 'sw-manifest.json'

export const isDocument = (file) => file.endsWith('.pdf')

// A short, deterministic fingerprint of the URL list. The cache name carries
// it, so a new deploy installs a fresh cache and the activate step drops the
// old one without guessing what changed.
export const versionOf = (urls) => {
  let hash = 2166136261
  for (const url of [...urls].sort()) {
    for (let index = 0; index < url.length; index += 1) {
      hash ^= url.charCodeAt(index)
      hash = Math.imul(hash, 16777619)
    }
  }
  return (hash >>> 0).toString(36)
}

export const buildManifest = ({ routes, files }) => {
  const size = (entry) => (typeof entry === 'object' ? entry.size || 0 : 0)
  const name = (entry) => (typeof entry === 'object' ? entry.path : entry)

  const appEntries = files.filter((entry) => isAppAsset(name(entry)))
  const docEntries = files.filter((entry) => isDocument(name(entry)))
  const app = appEntries.map((entry) => `/${name(entry)}`)
  const documents = docEntries.map((entry) => `/${name(entry)}`).sort()
  const urls = [...new Set(['/', '/sw-manifest.json', ...routes, ...app])].sort()

  return {
    version: versionOf(urls),
    urls,
    bytes: appEntries.reduce((total, entry) => total + size(entry), 0),
    documents,
    documentsBytes: docEntries.reduce((total, entry) => total + size(entry), 0),
  }
}
