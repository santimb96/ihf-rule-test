import { el, icon } from './render.js'
import { open as openDialog, closeButton } from './dialog.js'

// The offline panel lives in a dialog opened from the header, so the reader can
// ask for the catalogue from any page without walking back to the setup screen.
//
// The worker owns the cache; this module only speaks its small message protocol
// (`ihf-offline:*`), so the UI never touches Cache Storage directly.

const MB = 1024 * 1024
const HASH = '#sin-conexion'
const formatBytes = (bytes) => `${(bytes / MB).toFixed(1).replace('.', ',')} MB`

const supported = () => typeof navigator !== 'undefined' && 'serviceWorker' in navigator
const isProd = Boolean(import.meta.env?.PROD)

const listeners = new Set()
let readyPromise = null

// Memoised on purpose: callers need the registration, not a second resolve.
const ensureStarted = () => {
  if (!supported() || !isProd) return Promise.resolve(null)
  if (readyPromise) return readyPromise
  navigator.serviceWorker.addEventListener('message', (event) => {
    const data = event.data || {}
    if (!String(data.type || '').startsWith('ihf-offline:')) return
    for (const listener of listeners) listener(data)
  })
  readyPromise = navigator.serviceWorker
    .register('/sw.js')
    .then(() => navigator.serviceWorker.ready)
    .catch(() => null)
  return readyPromise
}

// `expects` keeps one reply from resolving another request: the download's
// "done" can land while a status call is open, and the status would answer
// with the wrong payload (no size, for example).
const ask = (payload, timeoutMs = 15000, expects = null) =>
  ensureStarted().then(
    (registration) =>
      new Promise((resolve) => {
        const active = registration && (registration.active || navigator.serviceWorker.controller)
        if (!active) {
          resolve(null)
          return
        }
        const timer = setTimeout(() => {
          listeners.delete(onMessage)
          resolve(null)
        }, timeoutMs)
        function onMessage (data) {
          if (data.type === 'ihf-offline:progress') return
          if (expects && data.type !== 'ihf-offline:error' && !expects.includes(data.type)) return
          clearTimeout(timer)
          listeners.delete(onMessage)
          resolve(data)
        }
        listeners.add(onMessage)
        active.postMessage(payload)
      }),
  )

const persist = () =>
  navigator.storage && navigator.storage.persist ? navigator.storage.persist().catch(() => false) : Promise.resolve(false)

export const openOfflineDialog = () => {
  if (!supported()) return null

  let busy = false
  let ready = false

  const statusText = el('p', { class: 'mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300' })
  const bar = el('div', { class: 'mt-3 hidden h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700' })
  const fill = el('div', { class: 'h-full w-0 rounded-full bg-brand-600 transition-all duration-300' })
  bar.appendChild(fill)

  const primaryLabel = el('span', { text: 'Descargar catálogo' })
  const primary = el('button', {
    type: 'button',
    'data-action': 'offline-download',
    class:
      'inline-flex min-h-11 items-center gap-2 rounded bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-500 disabled:cursor-not-allowed disabled:opacity-60',
  })
  primary.appendChild(icon('download', 'h-4 w-4'))
  primary.appendChild(primaryLabel)

  const includeDocs = el('input', { type: 'checkbox', class: 'h-4 w-4 shrink-0 accent-brand-600' })
  const docsLabel = el(
    'label',
    { class: 'inline-flex min-h-6 cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-300' },
    includeDocs,
    el('span', { text: 'Incluir los PDF del reglamento (+3,3 MB)' }),
  )

  const sync = (state) => {
    ready = state.status === 'ready'
    statusText.textContent = state.message
    if (ready) {
      primaryLabel.textContent = 'Actualizar descarga'
      primary.classList.remove('bg-brand-600', 'hover:bg-brand-500')
      primary.classList.add('bg-slate-700', 'hover:bg-slate-600')
    }
  }

  const refresh = () =>
    ensureStarted()
      .then(() => ask({ type: 'ihf-offline:status' }, 15000, ['ihf-offline:status']))
      .then((reply) => {
        if (!reply || reply.type === 'ihf-offline:error') {
          sync({ status: 'unknown', message: 'El navegador no pudo preparar la descarga sin conexión.' })
          return
        }
        const total = reply.total || 0
        if (reply.status === 'ready') {
          const withDocs = Boolean(reply.withDocuments && reply.documents)
          const totalBytes = (reply.bytes || 0) + (withDocs ? reply.documentsBytes || 0 : 0)
          const size = totalBytes ? formatBytes(totalBytes) : null
          const extra = withDocs ? ` + ${reply.documents} PDF` : ''
          sync({
            status: 'ready',
            message: `Listo sin conexión: ${total} archivos${extra}${size ? ` · ${size}` : ''}.`,
          })
          return
        }
        sync({
          status: reply.status,
          message:
            reply.status === 'partial'
              ? `Descarga incompleta (${reply.cached} de ${total}). Vuelve a intentarlo.`
              : 'Sin descarga todavía: necesita conexión una vez.',
        })
      })
      .catch(() => sync({ status: 'unknown', message: 'No se pudo consultar el estado de la descarga.' }))

  const run = () => {
    if (busy) return
    busy = true
    primary.disabled = true
    bar.classList.remove('hidden')
    fill.style.width = '0%'
    statusText.textContent = 'Descargando… puedes cerrar esta ventana y seguir navegando.'

    const onProgress = (data) => {
      const pct = data.total ? Math.round((data.done / data.total) * 100) : 0
      fill.style.width = `${pct}%`
      if (pct < 100) statusText.textContent = `Descargando… ${pct}% (${data.done} de ${data.total})`
    }
    listeners.add(onProgress)

    const finish = () => {
      busy = false
      primary.disabled = false
      listeners.delete(onProgress)
      bar.classList.add('hidden')
      refresh()
    }

    persist()
      .then(() => ask({ type: 'ihf-offline:download', documents: includeDocs.checked, forced: ready }, 300000, ['ihf-offline:done']))
      .then((reply) => {
        if (!reply) {
          statusText.textContent = 'El navegador bloqueó la descarga. Recarga la página e inténtalo otra vez.'
          finish()
          return
        }
        if (reply.type === 'ihf-offline:error' || reply.failed) {
          statusText.textContent = 'La descarga no se completó. Revisa la conexión y reinténtalo.'
        }
        finish()
      })
      .catch(() => {
        statusText.textContent = 'La descarga falló. Revisa la conexión y reinténtalo.'
        finish()
      })
  }

  primary.addEventListener('click', run)

  if (!isProd) {
    primary.disabled = true
    statusText.textContent = 'La descarga sin conexión solo funciona en el sitio publicado: probala con `pnpm build && pnpm preview`.'
  }

  const dialog = openDialog({
    id: 'offline-dialog',
    labelledBy: 'offline-title',
    className: 'w-full max-w-md rounded-md bg-white p-6 shadow-lift dark:bg-slate-900',
    initialFocus: primary,
    onClose: () => {
      listeners.delete(() => {})
      if ((window.location?.hash || '') === HASH && window.history?.replaceState) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search)
      }
    },
    children: [
      el(
        'div',
        { class: 'flex items-start justify-between gap-4' },
        el('h2', { id: 'offline-title', class: 'font-display text-xl font-bold text-ink', text: 'Estudiar sin conexión' }),
        closeButton(() => dialog?.close(), 'Cerrar'),
      ),
      el('p', {
        class: 'mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300',
        text: 'Guarda el catálogo completo en este dispositivo y sigue con los tests en un avión, un vestuario o cualquier sitio sin cobertura. Todo se queda en tu navegador.',
      }),
      statusText,
      bar,
      el('div', { class: 'mt-5 flex flex-wrap items-center gap-3' }, primary, docsLabel),
    ],
  })

  if (dialog && isProd) refresh()

  return dialog
}
