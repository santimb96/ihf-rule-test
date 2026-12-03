/**
 * Static pages for the catalogue.
 *
 * The app is a single-page tool: everything lives behind one URL, so search
 * engines can only index the home page. These builders turn the datasets the
 * app already ships (`data/questions.js`, `data/rules.js`) into one real URL per
 * study unit — topic, rule chapter and clarification set — with the text
 * rendered verbatim. Nothing here rewrites the study content, and the app
 * itself is untouched.
 *
 * These surfaces are for reading, so the layout is editorial: one measure-limited
 * column, references in the margin, hairline separators instead of card chrome,
 * and a sticky index where the page is long enough to need one.
 *
 * The module is pure: it returns `{ pages, sitemap }` and never writes files.
 * `seo/build.mjs` does the writing after `vite build`.
 */

import { chips, configureCatalogue, rulesUrl } from '../scripts/data.js'

const SITE_NAME = 'Catálogo IHF · Test no oficial'

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

const escapeAttribute = escapeHtml

export const slugify = (value) =>
  String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

const clip = (value, max) => {
  if (value.length <= max) return value
  const cut = value.slice(0, max - 1)
  const boundary = cut.lastIndexOf(' ')
  return `${(boundary > 0 ? cut.slice(0, boundary) : cut).trimEnd()}…`
}

const countByTopic = (questions) => {
  const counts = {}
  questions.forEach((question) => {
    counts[question.topic] = (counts[question.topic] || 0) + 1
  })
  return counts
}

// Theme bootstrap, copied from index.html so the stored preference applies
// before the first paint on every generated page too.
const THEME_BOOTSTRAP = `    if (localStorage.getItem('theme') === 'dark') {
      document.documentElement.classList.add('dark');
    } else if (localStorage.getItem('theme') === 'light') {
      document.documentElement.classList.remove('dark');
    } else if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
      document.documentElement.classList.add('dark');
    }`

const THEME_TOGGLE = `    (function () {
      var button = document.getElementById('theme-toggle');
      if (!button) return;
      button.addEventListener('click', function () {
        var dark = document.documentElement.classList.toggle('dark');
        localStorage.setItem('theme', dark ? 'dark' : 'light');
        button.setAttribute('aria-pressed', dark ? 'true' : 'false');
        button.setAttribute('aria-label', dark ? 'Activar tema claro' : 'Activar tema oscuro');
      });
    }());`

// --- primitives ----------------------------------------------------------

const focusRing =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 dark:focus-visible:outline-brand-300'

const primaryClass = `inline-flex items-center justify-center gap-2 rounded bg-gradient-to-r from-brand-600 to-brand-500 px-5 py-3 text-sm font-semibold text-white shadow-lift transition hover:-translate-y-0.5 hover:from-brand-500 hover:to-brand-400 active:translate-y-0 active:brightness-95 ${focusRing}`

const secondaryClass = `inline-flex items-center justify-center gap-2 rounded border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:border-brand-300 hover:bg-slate-50 hover:text-brand-700 active:translate-y-px dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-brand-600 dark:hover:bg-slate-800 dark:hover:text-brand-300 ${focusRing}`

const inlineLinkClass =
  'rounded font-medium text-brand-700 underline decoration-brand-300 decoration-1 underline-offset-2 transition hover:text-brand-600 hover:decoration-brand-500 dark:text-brand-300 dark:decoration-brand-700 dark:hover:text-brand-200'

const bodyText =
  'max-w-[62ch] text-pretty text-[15px] leading-7 text-slate-700 dark:text-slate-300 sm:text-base'

const mutedText = 'text-[13px] leading-6 text-slate-500 dark:text-slate-400'

const sectionTitle = 'font-display text-xl font-semibold tracking-tight text-ink dark:text-slate-100'

const svg = (path, className) =>
  `<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" focusable="false" class="${className}">${path}</svg>`

const chevronRight = (className = 'h-4 w-4') =>
  svg('<path fill-rule="evenodd" d="M7.21 14.77a.75.75 0 0 1 .02-1.06L11.17 10 7.23 6.29a.75.75 0 1 1 1.04-1.08l4.5 4.25a.75.75 0 0 1 0 1.08l-4.5 4.25a.75.75 0 0 1-1.06-.02Z" clip-rule="evenodd"/>', className)

const chevronLeft = (className = 'h-4 w-4') =>
  svg('<path fill-rule="evenodd" d="M12.79 5.23a.75.75 0 0 1-.02 1.06L8.83 10l3.94 3.71a.75.75 0 1 1-1.04 1.08l-4.5-4.25a.75.75 0 0 1 0-1.08l4.5-4.25a.75.75 0 0 1 1.06.02Z" clip-rule="evenodd"/>', className)

const checkIcon = (className = 'h-3.5 w-3.5') =>
  svg('<path fill-rule="evenodd" d="M16.7 5.3a1 1 0 0 1 0 1.4l-7.5 7.5a1 1 0 0 1-1.4 0l-3.5-3.5a1 1 0 1 1 1.4-1.4l2.8 2.79 6.8-6.8a1 1 0 0 1 1.4 0Z" clip-rule="evenodd"/>', className)

// --- page chrome ---------------------------------------------------------

const breadcrumb = (items) => `<nav aria-label="Ruta de navegación">
  <ol class="flex flex-wrap items-center gap-1 text-[13px] text-slate-500 dark:text-slate-400">
${items
    .map((item, index) => {
      const last = index === items.length - 1
      if (last) {
        return `    <li><span aria-current="page" class="px-1 font-medium text-slate-600 dark:text-slate-300">${escapeHtml(item.label)}</span></li>`
      }
      const link = `<a class="rounded px-1 transition hover:text-brand-700 dark:hover:text-brand-300 ${focusRing}" href="${escapeAttribute(item.href)}">${escapeHtml(item.label)}</a>`
      return `    <li>${link}</li>
    <li aria-hidden="true" class="text-slate-300 dark:text-slate-600">${chevronRight('h-3.5 w-3.5')}</li>`
    })
    .join('\n')}
  </ol>
</nav>`

const actions = (links) => `<div class="flex flex-wrap items-center gap-2">${links.join('')}</div>`

// Same navy gradient and court line art as the app hero, at the app hero's
// exact scale and placement: these reading pages bind to the product instead
// of looking like a separate microsite.
const courtArt = `<div class="pointer-events-none absolute -right-20 top-1/2 hidden -translate-y-1/2 text-white opacity-[0.15] sm:block">
          <svg viewBox="0 0 400 200" width="820" height="410" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true" focusable="false">
            <rect x="1.5" y="1.5" width="397" height="197"/>
            <line x1="200" y1="1.5" x2="200" y2="198.5"/>
            <path d="M1.5 25 A60 60 0 0 1 60 85 L60 115 A60 60 0 0 1 1.5 175"/>
            <path d="M398.5 25 A60 60 0 0 0 340 85 L340 115 A60 60 0 0 0 398.5 175"/>
            <line x1="1.5" y1="85" x2="1.5" y2="115" stroke-width="9"/>
            <line x1="398.5" y1="85" x2="398.5" y2="115" stroke-width="9"/>
          </svg>
        </div>`

// The app hero's one accent moment: a frosted pill with the accent check.
// Study heroes carry their single most useful fact in it.
const heroPillCheck = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="m5 13 4 4L19 7"/></svg>'

const pageHeader = ({ title, meta, pill, links }) => `      <header class="relative mt-5 overflow-hidden rounded-md bg-gradient-to-br from-brand-950 via-brand-900 to-brand-700 p-6 text-white shadow-lift sm:p-8">
        ${courtArt}
        <div class="relative max-w-3xl">
          <h1 class="font-display text-3xl font-bold leading-tight text-balance sm:text-4xl">${escapeHtml(title)}</h1>
          ${meta ? `<p class="mt-4 max-w-xl text-sm leading-relaxed text-brand-100/90 sm:text-base">${meta}</p>` : ''}
          ${pill ? `<p class="mt-6 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-white/90 sm:text-sm">
            <span class="h-3.5 w-3.5 shrink-0 text-accent-300">${heroPillCheck}</span>
            ${escapeHtml(pill)}
          </p>` : ''}
        </div>
      </header>
      ${links.length ? `<div class="mt-5">${actions(links)}</div>` : ''}`

const aside = ({ label, items, footer = '' }) => `<aside class="hidden lg:block">
        <div class="sticky top-6">
          <p class="text-xs font-semibold text-slate-500 dark:text-slate-400">${escapeHtml(label)}</p>
          <nav class="study-aside-scroll mt-3 max-h-[calc(100vh-9rem)] overflow-y-auto overscroll-contain pr-2">
            <ul class="space-y-1 border-l border-slate-200 dark:border-slate-800">
${items
    .map(
      (item) => `              <li><a class="-ml-px block border-l border-transparent py-1 pl-3 text-[13px] leading-5 text-slate-600 transition hover:border-brand-500 hover:text-brand-700 dark:text-slate-400 dark:hover:border-brand-400 dark:hover:text-brand-300 ${focusRing}" href="#${escapeAttribute(item.id)}">${escapeHtml(item.label)}</a></li>`,
    )
    .join('\n')}
            </ul>
          </nav>
          ${footer}
        </div>
      </aside>`

const pager = (items, current, base) => {
  const index = items.findIndex((item) => item.route === current)
  if (index === -1) return ''
  const previous = items[index - 1]
  const next = items[index + 1]
  if (!previous && !next) return ''
  const cell = (item, direction) => {
    if (!item) return '        <div></div>'
    const forward = direction === 'next'
    return `        <a class="group flex items-center gap-3 rounded border border-slate-200 bg-white px-4 py-3 transition hover:border-brand-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-brand-700 ${forward ? 'sm:flex-row-reverse sm:text-right' : ''} ${focusRing}" href="${escapeAttribute(item.route)}" rel="${forward ? 'next' : 'prev'}">
          <span class="shrink-0 text-slate-400 transition group-hover:text-brand-600 dark:text-slate-500 dark:group-hover:text-brand-300">${forward ? chevronRight() : chevronLeft()}</span>
          <span class="min-w-0">
            <span class="block text-xs text-slate-500 dark:text-slate-400">${forward ? 'Siguiente' : 'Anterior'}</span>
            <span class="block truncate font-display text-sm font-semibold text-ink group-hover:text-brand-700 dark:text-slate-100 dark:group-hover:text-brand-300">${escapeHtml(item.label)}</span>
          </span>
        </a>`
  }
  return `      <nav aria-label="Páginas de ${escapeHtml(base)}" class="mt-12 grid gap-3 border-t border-slate-200 pt-6 dark:border-slate-800 sm:grid-cols-2">
${cell(previous, 'prev')}
${cell(next, 'next')}
      </nav>`
}

// --- data helpers --------------------------------------------------------

const pdfUrl = (page) => {
  const url = rulesUrl(page)
  return url ? `/${url}` : null
}

const ruleChapter = (reference) => {
  const match = reference.match(/^(\d{1,2})\s*[:.]/)
  return match ? Number(match[1]) : null
}

// Keys for the same clarification appear twice in the extracted dataset
// ("4A" and "4.A"), and several lettered sub-sections repeat text that the
// parent entry already contains. Both would print the same rule twice on one
// page, so the list keeps the first key and only the entries whose text is not
// already inside a longer one.
const clarificationId = (key) => slugify(key.replace(/\./g, ''))

const keyParts = (key) => key.split('.').map((part) => (/^\d+$/.test(part) ? Number(part) : part.toLowerCase()))

const compareKeys = (left, right) => {
  const a = keyParts(left)
  const b = keyParts(right)
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    if (a[index] === undefined) return -1
    if (b[index] === undefined) return 1
    if (a[index] === b[index]) continue
    if (typeof a[index] !== typeof b[index]) return typeof a[index] === 'number' ? -1 : 1
    return a[index] < b[index] ? -1 : 1
  }
  return 0
}

export const clarificationEntries = (rules) => {
  const unique = new Map()
  Object.entries(rules.aclaraciones).forEach(([key, block]) => {
    const id = clarificationId(key)
    if (unique.has(id)) return
    unique.set(id, {
      key,
      id,
      block,
      // "a. existen influencias…" and "1. el equipo…" continue a parent entry;
      // "A. DIRECTRICES…" and "1. OMITIR…" are headings of their own.
      fragment: /^[A-Za-z0-9]+\.\s+[a-záéíóúñ]/.test(block.title.trim()),
    })
  })

  const all = [...unique.values()]
  return all
    .filter(
      (entry) =>
        !all.some(
          (other) =>
            other !== entry &&
            other.block.text.length > entry.block.text.length &&
            other.block.text.includes(entry.block.text),
        ),
    )
    .sort((a, b) => compareKeys(a.key, b.key))
}

const clarificationAnchor = (reference, rules) => {
  const match = reference.match(/(?:clarification|aclaraci[oó]n)\s*(?:no\.?\s*)?(\d{1,2}[A-Za-z0-9.]*)/i)
  if (!match) return null
  const wanted = match[1].replace(/\./g, '').toLowerCase()
  const key = Object.keys(rules.aclaraciones).find(
    (candidate) => candidate.replace(/\./g, '').toLowerCase() === wanted,
  )
  if (!key) return null

  const entries = clarificationEntries(rules)
  const block = rules.aclaraciones[key]
  const owner =
    entries.find((entry) => entry.id === clarificationId(key)) ||
    entries.find((entry) => entry.block.text.includes(block.text))
  return owner ? `aclaracion-${owner.id}` : null
}

const referenceLink = (reference, rules) => {
  const chapter = ruleChapter(reference)
  if (chapter !== null) return `/reglas/${chapter}/`
  const anchor = clarificationAnchor(reference, rules)
  return anchor ? `/aclaraciones/#${anchor}` : null
}

// The paragraph text repeats its own reference ("12:1 Se concede…"). The
// reference moves to the margin, so the body starts at the sentence. Both
// strings are the original text, only their position changes.
const splitReference = (key, text) => {
  if (!text.startsWith(key)) return { reference: key, body: text }
  return { reference: key, body: text.slice(key.length).trimStart() }
}

// Official text is dense with cross references ("ver reglas 4:2-3, 5:5, 6:7b").
// Matching only against the paragraph keys the rules dataset actually ships
// keeps scores and clock times (20:19, 59:26) from becoming links by mistake.
const referencePattern = /\b(\d{1,2}):(\d{1,2})([A-Za-z])?(?:-(\d{1,2}[A-Za-z]?|[A-Za-z]))?\b/g

const linkifyReferences = (text, rules) => {
  referencePattern.lastIndex = 0
  let output = ''
  let last = 0
  let match

  while ((match = referencePattern.exec(text)) !== null) {
    const [raw, chapter, number] = match
    const key = `${Number(chapter)}:${number}`
    if (!rules.paragraphs[key]) continue
    output += escapeHtml(text.slice(last, match.index))
    output += `<a class="${inlineLinkClass} ${focusRing}" href="/reglas/${Number(chapter)}/#${slugify(key)}">${escapeHtml(raw)}</a>`
    last = match.index + raw.length
  }

  if (!output) return escapeHtml(text)
  return output + escapeHtml(text.slice(last))
}

const pageLink = (page, className = mutedText) =>
  page
    ? `\n          <a class="mt-3 inline-flex items-center gap-1.5 rounded underline decoration-slate-300 decoration-1 underline-offset-4 transition hover:text-brand-700 hover:decoration-brand-400 dark:decoration-slate-600 dark:hover:text-brand-300 ${className} ${focusRing}" href="${escapeAttribute(pdfUrl(page))}" target="_blank" rel="noopener">Página ${escapeHtml(page)} de las Reglas de Juego</a>`
    : ''

// Official paragraphs often inline an enumeration ("…cuando: a. …; b. …"). Read
// as one block it is a wall of text; split into a lettered list it becomes
// scannable. No word is added, removed or reordered: the intro keeps its colon,
// the items keep their markers and semicolons.
const enumerationMarkers = (text) => {
  const markers = []
  const pattern = /([a-h])\.\s+/g
  let match
  while ((match = pattern.exec(text)) !== null) {
    const before = match.index === 0 ? ' ' : text[match.index - 1]
    if (!/[\s;:(]/.test(before)) continue
    markers.push({ letter: match[1], start: match.index, body: match.index + match[0].length })
  }
  return markers
}

const splitEnumeration = (text) => {
  const markers = enumerationMarkers(text)
  const runs = []
  let index = 0

  while (index < markers.length) {
    if (markers[index].letter !== 'a') {
      index += 1
      continue
    }
    const run = [markers[index]]
    let next = index + 1
    while (next < markers.length) {
      const expected = String.fromCharCode(run[run.length - 1].letter.charCodeAt(0) + 1)
      if (markers[next].letter !== expected) break
      run.push(markers[next])
      next += 1
    }
    if (run.length < 2) {
      index += 1
      continue
    }
    runs.push({ start: run[0].start, end: next < markers.length ? markers[next].start : text.length, run })
    index = next
  }

  if (!runs.length) return [{ type: 'p', text }]

  const blocks = []
  let cursor = 0
  for (const { start, end, run } of runs) {
    const intro = text.slice(cursor, start).trimEnd()
    if (intro) blocks.push({ type: 'p', text: intro })
    blocks.push({
      type: 'list',
      items: run.map((marker, position) => ({
        marker: `${marker.letter}.`,
        text: text
          .slice(marker.body, position + 1 < run.length ? run[position + 1].start : end)
          .trim(),
      })),
    })
    cursor = end
  }
  const tail = text.slice(cursor).trim()
  if (tail) blocks.push({ type: 'p', text: tail })
  return blocks
}

const renderStatement = (text, rules) =>
  splitEnumeration(text)
    .map((block, position) => {
      const spacing = position === 0 ? '' : ' mt-4'
      if (block.type === 'p') {
        return `<p class="${bodyText.replace('max-w-[62ch] ', 'max-w-[70ch] ')}${spacing}">${linkifyReferences(block.text, rules)}</p>`
      }
      const items = block.items
        .map(
          (item) => `                <li class="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-2 sm:grid-cols-[1.5rem_minmax(0,1fr)]">
                  <span class="font-mono text-xs font-semibold tabular-nums leading-7 text-slate-400 dark:text-slate-500">${escapeHtml(item.marker)}</span>
                  <span class="text-pretty text-[15px] leading-7 text-slate-700 dark:text-slate-300 sm:text-base">${linkifyReferences(item.text, rules)}</span>
                </li>`,
        )
        .join('\n')
      return `              <ul class="mt-4 max-w-[70ch] space-y-2.5 border-l border-slate-200 pl-3 dark:border-slate-800 sm:pl-4">
${items}
              </ul>`
    })
    .join('\n')

// Jump indexes reuse the quiz screen's pill grammar (tap-sized, tabular,
// neutral until hovered) so navigating a long study page feels like the test.
const indexPill = (href, label) => `<li><a class="inline-flex h-9 min-w-[36px] items-center justify-center rounded bg-slate-100 px-2 text-xs font-bold tabular-nums text-slate-600 transition hover:bg-brand-100 hover:text-brand-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-brand-900/40 dark:hover:text-brand-200 ${focusRing}" href="${escapeAttribute(href)}">${escapeHtml(label)}</a></li>`

const questionIndex = (questions) => `<details class="group mt-4 rounded-md border border-slate-200 bg-white px-4 py-3 shadow-card dark:border-slate-800">
          <summary class="flex cursor-pointer list-none items-center gap-2 rounded text-sm font-semibold text-slate-700 dark:text-slate-200 ${focusRing} [&::-webkit-details-marker]:hidden">
            <span>Índice de preguntas</span>
            <span class="text-slate-400 transition group-open:rotate-90 dark:text-slate-500">${chevronRight()}</span>
          </summary>
          <ol class="mt-3 flex max-w-2xl flex-wrap gap-1.5">
${questions
    .map((question) => `            ${indexPill(`#pregunta-${slugify(question.id)}`, question.id)}`)
    .join('\n')}
          </ol>
        </details>`

const backToTop = `<p class="mt-8">
          <a class="inline-flex items-center gap-2 rounded text-[13px] text-slate-500 transition hover:text-brand-700 dark:text-slate-400 dark:hover:text-brand-300 ${focusRing}" href="#main">${chevronLeft('h-3.5 w-3.5 rotate-90')} Volver arriba</a>
        </p>`

const mobileIndex = ({ label, items, variant = 'titles' }) => {
  const list =
    variant === 'refs'
      ? `<ol class="mt-3 flex flex-wrap gap-1.5">
${items.map((item) => `            ${indexPill(`#${item.id}`, item.label)}`).join('\n')}
          </ol>`
      : `<ol class="mt-2 space-y-0.5 border-l border-slate-200 dark:border-slate-800">
${items
    .map(
      (item) => `            <li><a class="-ml-px block border-l border-transparent py-1 pl-3 text-sm leading-5 text-slate-600 transition hover:border-brand-500 hover:text-brand-700 dark:text-slate-400 dark:hover:border-brand-400 dark:hover:text-brand-300 ${focusRing}" href="#${escapeAttribute(item.id)}">${escapeHtml(item.label)}</a></li>`,
    )
    .join('\n')}
          </ol>`

  return `<details class="group mb-8 rounded-md border border-slate-200 bg-white px-4 py-3 shadow-card dark:border-slate-800 lg:hidden">
          <summary class="flex cursor-pointer list-none items-center justify-between gap-3 rounded text-sm font-semibold text-slate-700 dark:text-slate-200 ${focusRing} [&::-webkit-details-marker]:hidden">
            ${escapeHtml(label)}
            <span class="text-slate-400 transition group-open:rotate-90 dark:text-slate-500">${chevronRight()}</span>
          </summary>
          ${list}
        </details>`
}

// --- content blocks ------------------------------------------------------

// Study question card: same anatomy as the results review card (id badge,
// measure-limited question copy, boxed option rows, tinted answer line) so a
// student who knows the app's review reads these pages with zero new grammar.
const questionItem = (question, rules) => {
  const correct = new Set(question.answer)
  const options = question.options
    .map((option) => {
      const isCorrect = correct.has(option.letter)
      const row = isCorrect
        ? 'border-emerald-200 bg-emerald-50/80 dark:border-emerald-800 dark:bg-emerald-950/40'
        : 'border-slate-100 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/40'
      const badge = isCorrect
        ? 'bg-emerald-700 text-white'
        : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-200'
      const text = isCorrect
        ? 'text-slate-800 dark:text-emerald-50'
        : 'text-slate-500 dark:text-slate-300'
      return `                <li class="flex items-center gap-2.5 rounded border px-3 py-2 ${row}">
                  <span class="grid h-6 w-6 shrink-0 place-items-center rounded text-[11px] font-bold ${badge}">${option.letter}</span>
                  <span class="flex-1 text-xs leading-relaxed ${text}">${escapeHtml(option.text)}</span>
                  ${isCorrect ? `<span class="shrink-0 text-emerald-600 dark:text-emerald-300">${checkIcon('h-4 w-4')}</span>` : ''}
                </li>`
    })
    .join('\n')

  const references = chips(question)
    .map((chip) => {
      const href = referenceLink(chip.raw, rules) || pdfUrl(chip.page)
      const label = escapeHtml(chip.label)
      const chipClass =
        'rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
      if (!href) return `<span class="${chipClass}">${label}</span>`
      const external = href.startsWith('/documents/')
      return `<a class="${chipClass} transition hover:border-brand-300 hover:text-brand-700 dark:hover:border-brand-600 dark:hover:text-brand-300 ${focusRing}" href="${escapeAttribute(href)}"${external ? ' target="_blank" rel="noopener"' : ''}>${label}</a>`
    })
    .join(' ')

  return `          <li id="pregunta-${slugify(question.id)}">
            <article class="rounded-md border border-slate-200 bg-white p-4 shadow-card dark:border-slate-800 sm:p-5">
              <div class="flex flex-wrap items-center gap-2">
                <span class="rounded bg-brand-600 px-1.5 py-0.5 font-display text-[11px] font-bold text-white">${escapeHtml(question.id)}</span>
                ${correct.size > 1 ? '<span class="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">respuesta múltiple</span>' : ''}
              </div>
              <h3 class="mt-3 max-w-[60ch] text-sm font-medium leading-relaxed text-ink dark:text-slate-100 sm:text-[15px]">${escapeHtml(question.text)}</h3>
              <ul class="mt-3 max-w-[72ch] space-y-2">
${options}
              </ul>
              <dl class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                <div class="flex items-center gap-2">
                  <dt class="text-slate-500 dark:text-slate-400">Respuesta correcta</dt>
                  <dd class="rounded bg-emerald-100 px-2 py-1 font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">${escapeHtml(question.answer.join(', '))}</dd>
                </div>
                <div class="flex min-w-0 items-center gap-2">
                  <dt class="shrink-0 text-slate-500 dark:text-slate-400">Reglas</dt>
                  <dd class="flex min-w-0 flex-wrap gap-1.5">${references}</dd>
                </div>
              </dl>
            </article>
          </li>`
}

const ruleParagraph = (key, block, rules) => {
  const { reference, body } = splitReference(key, block.text)
  const id = slugify(key)
  return `          <article id="${id}" class="rounded-md border border-slate-200 bg-white p-4 shadow-card dark:border-slate-800 sm:p-5">
            <h2 class="font-display text-sm font-semibold tabular-nums leading-7">
              <a class="rounded bg-brand-600 px-1.5 py-0.5 font-mono text-[11px] font-bold text-white transition hover:bg-brand-500 ${focusRing}" href="#${id}">${escapeHtml(reference)}</a>
            </h2>
            <div class="mt-3 min-w-0">
${renderStatement(body, rules)}${pageLink(block.page)}
            </div>
          </article>`
}

const guideline = (block, rules) => `          <article class="rounded-md border border-slate-200 bg-white p-4 shadow-card dark:border-slate-800 sm:p-5">
            <h3 class="max-w-[62ch] text-pretty font-display text-sm font-semibold leading-snug text-ink dark:text-slate-100">${escapeHtml(block.title)}</h3>
            <div class="mt-3">${renderStatement(block.text, rules)}</div>${pageLink(block.page)}
          </article>`

const clarification = (entry, rules) => {
  const { id, block, fragment } = entry
  const body = block.text.startsWith(block.title) ? block.text.slice(block.title.length).trimStart() : block.text
  const heading = fragment
    ? ''
    : `<h2 id="aclaracion-${id}" class="flex flex-wrap items-center gap-2 max-w-[62ch] font-display text-sm font-semibold leading-snug text-ink dark:text-slate-100">
        <span class="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">${escapeHtml(entry.key)}</span>
        ${escapeHtml(block.title)}
      </h2>`
  return `          <article class="rounded-md border border-slate-200 bg-white p-4 shadow-card dark:border-slate-800 sm:p-5">
            ${heading}
            <div class="${fragment ? '' : 'mt-3'}">${renderStatement(body, rules)}</div>${pageLink(block.page)}
          </article>`
}

// Hub listing reuses the setup screen's topic-chip anatomy (`option` rows with
// a mono code badge, label, count and a trailing affordance) so /temas/ and
// /reglas/ read like the catalogue picker the app already ships.
const hubChip = ({ href, ordinal, label, meta }) => `        <li>
          <a class="option group flex w-full items-center gap-3 rounded border border-slate-200 bg-white px-3.5 py-3 text-left transition hover:border-brand-300 hover:shadow-card dark:border-slate-700 dark:bg-slate-800/60 dark:hover:border-brand-600 ${focusRing}" href="${escapeAttribute(href)}">
            <span class="grid h-8 min-w-8 shrink-0 place-items-center rounded border border-slate-200 bg-slate-50 px-1.5 font-mono text-xs font-semibold tabular-nums text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">${escapeHtml(ordinal)}</span>
            <span class="min-w-0 flex-1">
              <span class="block text-sm font-semibold leading-snug text-ink dark:text-slate-100">${escapeHtml(label)}</span>
              <span class="mt-0.5 block text-xs text-slate-600 dark:text-slate-400">${escapeHtml(meta)}</span>
            </span>
            <span class="shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600 dark:text-slate-600 dark:group-hover:text-brand-300">${chevronRight()}</span>
          </a>
        </li>`

// --- layout --------------------------------------------------------------

const jsonLdScript = (data) =>
  `  <script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`

const breadcrumbData = (site, items) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map((item, index) => ({
    '@type': 'ListItem',
    position: index + 1,
    name: item.label,
    item: new URL(item.href, site).href,
  })),
})

const layout = ({ title, description, canonical, shell, jsonLd = [], body }) => `<!doctype html>
<html lang="es" class="study-page">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <meta name="theme-color" content="#ffffff">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeAttribute(description)}">
  <meta name="robots" content="index, follow">
  <link rel="canonical" href="${escapeAttribute(canonical)}">
  <meta property="og:type" content="article">
  <meta property="og:url" content="${escapeAttribute(canonical)}">
  <meta property="og:site_name" content="${escapeAttribute(SITE_NAME)}">
  <meta property="og:title" content="${escapeAttribute(title)}">
  <meta property="og:description" content="${escapeAttribute(description)}">
  <meta property="og:image" content="${escapeAttribute(shell.ogImage)}">
  <meta property="og:locale" content="es_ES">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeAttribute(title)}">
  <meta name="twitter:description" content="${escapeAttribute(description)}">
  <meta name="twitter:image" content="${escapeAttribute(shell.ogImage)}">
${shell.head}
${jsonLd.map(jsonLdScript).join('\n')}
  <script>
${THEME_BOOTSTRAP}
  </script>
</head>
<body class="bg-slate-50 font-sans text-slate-800 antialiased">
  <div id="app" class="flex flex-col">
    <a href="#main" class="sr-only rounded bg-brand-700 px-4 py-2 text-sm font-semibold text-white focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50">Saltar al contenido</a>
${shell.header}
    <main id="main" class="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 lg:py-14">
${body}
    </main>
${shell.footer}
  </div>
  <script>
${THEME_TOGGLE}
  </script>
</body>
</html>
`

// --- pages ---------------------------------------------------------------

export const buildPages = ({ data, rules, site, shell }) => {
  const counts = countByTopic(data.questions)
  configureCatalogue({ meta: data.meta, topics: data.topics, counts })

  const pages = []
  const today = data.meta.generated
  const ruleChapters = [...new Set(Object.keys(rules.paragraphs).map((key) => Number(key.split(':')[0])))].sort(
    (a, b) => a - b,
  )
  const home = new URL('/', site).href

  const topicEntries = data.topics.map((topic) => ({
    route: `/temas/${slugify(`${topic.id} ${topic.label}`)}/`,
    label: topic.label,
    topic,
    meta: `${counts[topic.id] || 0} preguntas`,
  }))

  const chapterEntries = ruleChapters.map((chapter) => ({
    route: `/reglas/${chapter}/`,
    label: `Regla ${chapter}`,
    chapter,
    meta: `${Object.keys(rules.paragraphs).filter((key) => Number(key.split(':')[0]) === chapter).length} párrafos`,
  }))

  const testAction = `<a class="${primaryClass}" href="/">Prepara tu test de reglas de juego</a>`

  // --- topic hub --------------------------------------------------------
  {
    const canonical = new URL('/temas/', site).href
    const title = 'Temas del catálogo IHF · Test de reglas'
    const description = `${data.topics.length} bloques temáticos del catálogo oficial IHF (ed. julio 2025) con sus preguntas, respuestas correctas y directrices.`
    pages.push({
      route: '/temas/',
      lastmod: today,
      html: layout({
        title,
        description,
        canonical,
        shell,
        jsonLd: [breadcrumbData(site, [{ href: '/', label: 'Inicio' }, { href: '/temas/', label: 'Temas' }])],
        body: `${breadcrumb([{ href: '/', label: 'Inicio' }, { href: '/temas/', label: 'Temas' }])}
${pageHeader({
    title: 'Temas del catálogo IHF',
    meta: `${data.questions.length} preguntas del catálogo oficial IHF (ed. julio 2025), repartidas en ${data.topics.length} bloques temáticos, con la respuesta correcta y las directrices que la justifican.`,
    pill: 'Una o varias respuestas correctas por pregunta',
    links: [testAction],
  })}
      <ul class="mt-6 grid gap-3 sm:grid-cols-2">
${topicEntries
    .map((entry) => hubChip({ href: entry.route, ordinal: entry.topic.id, label: entry.label, meta: entry.meta }))
    .join('\n')}
      </ul>`,
      }),
    })
  }

  // --- topic pages ------------------------------------------------------
  for (const entry of topicEntries) {
    const { topic } = entry
    const questions = data.questions.filter((question) => question.topic === topic.id)
    const count = questions.length
    const canonical = new URL(entry.route, site).href
    const title = `${clip(topic.label, 44)} · Catálogo IHF`
    const description = clip(
      `${topic.label}: ${count} preguntas del catálogo oficial IHF (ed. julio 2025) con la respuesta correcta y las directrices que la justifican.`,
      158,
    )
    const pdf = pdfUrl(topic.rulesPage)
    const crumb = [
      { href: '/', label: 'Inicio' },
      { href: '/temas/', label: 'Temas' },
      { href: entry.route, label: topic.label },
    ]
    const relatedChapter = ruleChapters.includes(Number(topic.id)) ? `/reglas/${Number(topic.id)}/` : null
    const links = [testAction]
    if (pdf) links.push(`<a class="${secondaryClass}" href="${escapeAttribute(pdf)}" target="_blank" rel="noopener">Reglas de juego (1 jul 2025)</a>`)
    if (relatedChapter) links.push(`<a class="${secondaryClass}" href="${relatedChapter}">Regla ${escapeHtml(topic.id)}</a>`)

    pages.push({
      route: entry.route,
      lastmod: today,
      html: layout({
        title,
        description,
        canonical,
        shell,
        jsonLd: [
          breadcrumbData(site, crumb),
          {
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            name: title,
            description,
            url: canonical,
            inLanguage: 'es',
            isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: home },
            about: { '@type': 'Thing', name: topic.label },
            numberOfItems: count,
          },
        ],
        body: `${breadcrumb(crumb)}
${pageHeader({
    title: topic.label,
    meta: `${count} preguntas del catálogo oficial IHF (ed. julio 2025), con la respuesta correcta y las directrices que la justifican.`,
    pill: `${count} preguntas con respuesta correcta y directrices`,
    links,
  })}
      <section class="mt-10" aria-labelledby="preguntas">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 id="preguntas" class="${sectionTitle}">Preguntas</h2>
          <span class="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300">${count} preguntas</span>
        </div>
        ${count >= 12 ? questionIndex(questions) : ''}
        <ol class="mt-4 space-y-3">
${questions.map((question) => questionItem(question, rules)).join('\n')}
        </ol>
        ${count >= 12 ? backToTop : ''}
      </section>${pager(topicEntries, entry.route, 'temas')}`,
      }),
    })
  }

  // --- rule hub ---------------------------------------------------------
  {
    const canonical = new URL('/reglas/', site).href
    const title = 'Reglas de Juego IHF · Texto por regla'
    const description = `Reglas de Juego IHF - Septiembre 2025 párrafo a párrafo: ${Object.keys(rules.paragraphs).length} párrafos en ${ruleChapters.length} reglas, con sus directrices.`
    pages.push({
      route: '/reglas/',
      lastmod: rules.meta.generated,
      html: layout({
        title,
        description,
        canonical,
        shell,
        jsonLd: [breadcrumbData(site, [{ href: '/', label: 'Inicio' }, { href: '/reglas/', label: 'Reglas' }])],
        body: `${breadcrumb([{ href: '/', label: 'Inicio' }, { href: '/reglas/', label: 'Reglas' }])}
${pageHeader({
    title: 'Reglas de Juego IHF',
    meta: `${escapeHtml(rules.meta.source)}. ${Object.keys(rules.paragraphs).length} párrafos en ${ruleChapters.length} reglas, con las directrices y aclaraciones oficiales.`,
    pill: 'Texto oficial párrafo a párrafo, con sus directrices',
    links: [
      testAction,
      `<a class="${secondaryClass}" href="/aclaraciones/">Aclaraciones a las Reglas de Juego</a>`,
    ],
  })}
      <ul class="mt-6 grid gap-3 sm:grid-cols-2">
${chapterEntries
    .map((entry) => hubChip({ href: entry.route, ordinal: String(entry.chapter).padStart(2, '0'), label: entry.label, meta: entry.meta }))
    .join('\n')}
      </ul>`,
      }),
    })
  }

  // --- rule chapter pages ----------------------------------------------
  for (const entry of chapterEntries) {
    const { chapter } = entry
    const paragraphs = Object.entries(rules.paragraphs)
      .filter(([key]) => Number(key.split(':')[0]) === chapter)
      .map(([key, block]) => ({ key, ...block }))
    const guidelines = Object.entries(rules.directrices)
      .filter(([key]) => Number(key.split(':')[0]) === chapter)
      .flatMap(([, blocks]) => blocks)
    const relatedTopic = data.topics.find((topic) => topic.id === String(chapter))
    const canonical = new URL(entry.route, site).href
    const title = `Regla ${chapter} · Reglas de Juego IHF`
    const description = clip(
      `${rules.meta.source}. Regla ${chapter}: ${paragraphs.length} párrafos${guidelines.length ? ` y ${guidelines.length} directrices` : ''}.`,
      158,
    )
    const crumb = [
      { href: '/', label: 'Inicio' },
      { href: '/reglas/', label: 'Reglas' },
      { href: entry.route, label: `Regla ${chapter}` },
    ]
    const links = []
    if (relatedTopic) {
      links.push(
        `<a class="${primaryClass}" href="/temas/${slugify(`${relatedTopic.id} ${relatedTopic.label}`)}/">Preguntas de ${escapeHtml(relatedTopic.label)}</a>`,
      )
    }
    if (relatedTopic && pdfUrl(relatedTopic.rulesPage)) {
      links.push(`<a class="${secondaryClass}" href="${escapeAttribute(pdfUrl(relatedTopic.rulesPage))}" target="_blank" rel="noopener">PDF de las reglas</a>`)
    }
    const guidelinesSection = guidelines.length
      ? `
      <section class="mt-10" aria-labelledby="directrices">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 id="directrices" class="${sectionTitle}">Directrices</h2>
          <span class="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300">${guidelines.length} directrices</span>
        </div>
        <div class="mt-4 space-y-3">
${guidelines.map((block) => guideline(block, rules)).join('\n')}
        </div>
      </section>`
      : ''

    pages.push({
      route: entry.route,
      lastmod: rules.meta.generated,
      html: layout({
        title,
        description,
        canonical,
        shell,
        jsonLd: [
          breadcrumbData(site, crumb),
          {
            '@context': 'https://schema.org',
            '@type': 'Article',
            headline: `Regla ${chapter}`,
            description,
            url: canonical,
            inLanguage: 'es',
            isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: home },
            about: { '@type': 'Thing', name: relatedTopic ? relatedTopic.label : `Regla ${chapter}` },
          },
        ],
        body: `${breadcrumb(crumb)}
${pageHeader({
    title: `Regla ${chapter}`,
    meta: `${escapeHtml(rules.meta.source)} · ${paragraphs.length} párrafos${guidelines.length ? ` · ${guidelines.length} directrices` : ''}`,
    pill: guidelines.length ? `${guidelines.length} directrices oficiales incluidas` : 'Texto oficial párrafo a párrafo',
    links,
  })}
      <div class="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_14rem] lg:gap-16">
        <div class="min-w-0">
          ${mobileIndex({ label: 'En esta regla', items: paragraphs.map(({ key }) => ({ id: slugify(key), label: key })), variant: 'refs' })}
          <div class="space-y-3">
${paragraphs.map(({ key, ...block }) => ruleParagraph(key, block, rules)).join('\n')}
          </div>${guidelinesSection}
        </div>
${aside({
    label: 'En esta regla',
    items: paragraphs.map(({ key }) => ({ id: slugify(key), label: key })),
  })}
      </div>${pager(chapterEntries, entry.route, 'reglas')}`,
      }),
    })
  }

  // --- clarifications ---------------------------------------------------
  {
    const route = '/aclaraciones/'
    const canonical = new URL(route, site).href
    const entries = clarificationEntries(rules)
    const headings = entries.filter((entry) => !entry.fragment)
    const official = entries.filter((entry) => /^\d+$/.test(entry.key)).length
    const title = 'Aclaraciones a las Reglas de Juego IHF'
    const description = clip(
      `${rules.meta.source}: ${official} aclaraciones oficiales sobre la interpretación de las reglas.`,
      158,
    )
    const crumb = [
      { href: '/', label: 'Inicio' },
      { href: '/reglas/', label: 'Reglas' },
      { href: route, label: 'Aclaraciones' },
    ]
    pages.push({
      route,
      lastmod: rules.meta.generated,
      html: layout({
        title,
        description,
        canonical,
        shell,
        jsonLd: [
          breadcrumbData(site, crumb),
          {
            '@context': 'https://schema.org',
            '@type': 'Article',
            headline: title,
            description,
            url: canonical,
            inLanguage: 'es',
            isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: home },
          },
        ],
        body: `${breadcrumb(crumb)}
${pageHeader({
    title: 'Aclaraciones a las Reglas de Juego IHF',
    meta: `${escapeHtml(rules.meta.source)} · ${official} aclaraciones oficiales`,
    pill: 'Interpretación oficial de las Reglas de Juego',
    links: [
      testAction,
      `<a class="${secondaryClass}" href="/reglas/">Reglas de Juego</a>`,
    ],
  })}
      <div class="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_15rem] lg:gap-16">
        <div class="min-w-0">
          ${mobileIndex({
    label: 'Aclaraciones',
    items: headings.map((entry) => ({ id: `aclaracion-${entry.id}`, label: clip(entry.block.title, 60) })),
  })}
          <div class="space-y-3">
${entries.map((entry) => clarification(entry, rules)).join('\n')}
          </div>
        </div>
${aside({
    label: 'Aclaraciones',
    items: headings.map((entry) => ({ id: `aclaracion-${entry.id}`, label: clip(entry.block.title, 60) })),
  })}
      </div>`,
      }),
    })
  }

  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${home}</loc>
    <lastmod>${today}</lastmod>
  </url>
${pages
    .map(
      (page) => `  <url>
    <loc>${new URL(page.route, site).href}</loc>
    <lastmod>${page.lastmod}</lastmod>
  </url>`,
    )
    .join('\n')}
</urlset>
`

  return { pages, sitemap }
}
