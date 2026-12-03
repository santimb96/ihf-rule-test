import { el, icon, toast } from './render.js'

// The offline panel for the setup screen: it asks the service worker for the
// catalogue and reports progress. Everything stays on the device; there is no
// account, no upload.
//
// The worker owns the cache; this module only speaks its small message
// protocol (`ihf-offline:*`), so the UI never touches Cache Storage directly.

const MB = 1024 * 1024
const formatBytes = (bytes) => `${(bytes / MB).toFixed(1).replace('.', ',')} MB`

const supported = () => typeof navigator !== 'undefined' && 'serviceWorker' in navigator

// One listener for every reply: the worker answers to `event.source`, which is
// this page, and the payload carries its own type.
const listeners = new Set()
let readyPromise = null

// Memoised on purpose: callers need the registration, not a second resolve.
const ensureStarted = () => {
  if (!supported()) return Promise.resolve(null)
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

const ask = (payload, timeoutMs = 15000) =>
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
          if (data.type === 'ihf-offline:error') {
            clearTimeout(timer)
            listeners.delete(onMessage)
            resolve({ type: 'ihf-offline:error', message: data.message })
            return
          }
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

export const mountOfflineCard = () => {
  if (!supported()) return null

  let busy = false
  let ready = false

  const statusText = el('p', { class: 'mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300' })
  const bar = el('div', { class: 'mt-3 hidden h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700' })
  const fill = el('div', { class: 'h-full w-0 rounded-full bg-brand-600 transition-all duration-300' })
  bar.appendChild(fill)

  const download = el('button', {
    type: 'button',
    'data-action': 'offline-download',
    class:
      'inline-flex min-h-11 items-center gap-2 rounded bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-500 disabled:cursor-not-allowed disabled:opacity-60',
  })
  const downloadLabel = el('span', { text: 'Descargar catálogo' })
  download.appendChild(icon('download', 'h-4 w-4'))
  download.appendChild(downloadLabel)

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
      downloadLabel.textContent = 'Actualizar descarga'
      download.classList.remove('bg-brand-600', 'hover:bg-brand-500')
      download.classList.add('bg-slate-700', 'hover:bg-slate-600')
    }
  }

  const refresh = () =>
    ensureStarted()
      .then(() => ask({ type: 'ihf-offline:status' }))
      .then(async (reply) => {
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
            message: `Listo sin conexión: ${total} archivos${extra}${size ? ` · ${size}` : ''} en este dispositivo.`,
          })
          return
        }
        sync({
          status: reply.status,
          message:
            reply.status === 'partial'
              ? `Descarga incompleta (${reply.cached} de ${total}). Vuelve a intentarlo.`
              : 'Sin descarga todavía: necesitas conexión una vez.',
        })
      })
      .catch(() => sync({ status: 'unknown', message: 'No se pudo consultar el estado de la descarga.' }))

  const run = () => {
    if (busy) return
    busy = true
    download.disabled = true
    bar.classList.remove('hidden')
    fill.style.width = '0%'
    statusText.textContent = 'Descargando… puedes seguir en esta pestaña.'

    const onProgress = (data) => {
      const pct = data.total ? Math.round((data.done / data.total) * 100) : 0
      fill.style.width = `${pct}%`
      if (pct < 100) statusText.textContent = `Descargando… ${pct}% (${data.done} de ${data.total})`
    }
    listeners.add(onProgress)

    const finish = () => {
      busy = false
      download.disabled = false
      listeners.delete(onProgress)
      bar.classList.add('hidden')
      refresh()
    }

    persist()
      .then(() => ask({ type: 'ihf-offline:download', documents: includeDocs.checked, forced: ready }, 300000))
      .then((reply) => {
        if (!reply) {
          statusText.textContent = 'El navegador bloqueó la descarga. Recarga la página e inténtalo otra vez.'
          finish()
          return
        }
        if (reply.type === 'ihf-offline:error') {
          statusText.textContent = 'La descarga falló a mitad. Revisa la conexión y reinténtalo.'
          toast('No se pudo completar la descarga sin conexión.')
          finish()
          return
        }
        if (reply.failed) {
          toast(`Faltaron ${reply.failed} archivos. Vuelve a intentarlo con mejor conexión.`)
        }
        finish()
      })
      .catch(() => {
        statusText.textContent = 'La descarga falló. Revisa la conexión y reinténtalo.'
        finish()
      })
  }

  download.addEventListener('click', run)

  const offlineHint = el('span', { class: 'text-xs font-medium text-slate-500 dark:text-slate-400' })
  const syncConnection = () => {
    offlineHint.textContent = navigator.onLine ? '' : 'Estás sin conexión.'
  }
  window.addEventListener('online', syncConnection)
  window.addEventListener('offline', syncConnection)
  syncConnection()

  const card = el(
    'section',
    {
      class: 'mt-6 rounded-md border border-slate-200/80 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-slate-900 sm:p-6',
      'data-offline-card': 'true',
    },
    el(
      'div',
      { class: 'flex items-start gap-3' },
      el('span', {
        class:
          'grid h-10 w-10 shrink-0 place-items-center rounded-md bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-200',
        kids: [icon('download', 'h-5 w-5')],
      }),
      el(
        'div',
        { class: 'min-w-0' },
        el('h2', { class: 'font-display text-lg font-semibold leading-tight text-ink', text: 'Estudiar sin conexión' }),
        el('p', {
          class: 'mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300',
          text: 'Guarda el catálogo completo en este dispositivo y sigue con los tests en un avión, un vestuario o cualquier sitio sin cobertura. Todo se queda en tu navegador.',
        }),
      ),
    ),
    statusText,
    bar,
    el('div', { class: 'mt-4 flex flex-wrap items-center gap-3' }, download, docsLabel, offlineHint),
  )

  refresh()

  return card
}
