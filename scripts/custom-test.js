import { load, questions, topics } from './data.js'
import { el, icon, mount } from './render.js'
import { closeButton, open as openDialog } from './dialog.js'
import { PASS_PERCENT } from './scoring.js'

// The custom test: a modal that picks the size, the time limit and the question
// bank (whole blocks or single questions) with a live search. The selected
// questions are the bank; the size samples from it, so selecting fewer
// questions than the requested size uses exactly those.

export const SIZES = [5, 10, 20, 30]
export const MINUTES = [5, 15, 25, 35]
export const PREFS_KEY = 'ihf.custom.v1'
const DEFAULT_SIZE = 10
const DEFAULT_MINUTES = 15

// Accents and case are noise in a search box: "area" must find "área".
export const normalizeQuery = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()

// The query is tokenized once per keystroke, and every haystack is normalized
// once when the modal is built: 432 rows must not re-normalize on every input.
export const queryTokens = (value) => normalizeQuery(value).split(/\s+/).filter(Boolean)

export const searchText = (question, blockLabel = '') =>
  normalizeQuery(
    [question.id, question.text, question.rules, blockLabel, ...(question.options || []).map((option) => option.text)].join(' '),
  )

export const matchesText = (haystack, query) => {
  const tokens = Array.isArray(query) ? query : queryTokens(query)
  if (!tokens.length) return true
  return tokens.every((token) => haystack.includes(token))
}

// Every word must appear somewhere in the question: id, statement, options or
// block label. That keeps "portero area" narrowing instead of widening.
export const matchesQuestion = (question, query, blockLabel = '') =>
  matchesText(searchText(question, blockLabel), query)

const readPrefs = () => {
  try {
    const parsed = JSON.parse(globalThis.localStorage?.getItem(PREFS_KEY) || 'null')
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

const savePrefs = (size, minutes, hints) => {
  try {
    globalThis.localStorage?.setItem(PREFS_KEY, JSON.stringify({ v: 1, size, minutes, hints }))
  } catch {
    // Private mode or a full quota: the test still starts with this config.
  }
}

const pickClass = (on) =>
  `rounded border px-3 py-3 text-center text-sm font-semibold transition ${
    on
      ? 'border-brand-500 bg-brand-50 text-brand-700 shadow-card ring-1 ring-brand-500 dark:border-brand-500 dark:bg-brand-900/40 dark:text-brand-200'
      : 'border-slate-200 bg-white text-slate-600 hover:border-brand-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300 dark:hover:border-brand-500'
  }`

const questionRowClass = (on) =>
  `option flex w-full items-start gap-3 rounded border px-3 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-600 ${
    on
      ? 'border-brand-500 bg-brand-50/80 dark:border-brand-500 dark:bg-brand-900/30'
      : 'border-slate-200 bg-white hover:border-brand-300 dark:border-slate-700 dark:bg-slate-800/40'
  }`

const checkClass = (on) =>
  `grid h-[18px] w-[18px] shrink-0 place-items-center rounded border-2 transition ${
    on ? 'border-brand-600 bg-brand-600' : 'border-slate-300 bg-transparent dark:border-slate-600'
  }`

const blockToggleClass = (expanded) =>
  `flex flex-1 items-center gap-3 px-3 py-3 text-left outline-none transition hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-600 dark:hover:bg-slate-800/40 ${
    expanded ? 'bg-slate-50/80 dark:bg-slate-800/60' : ''
  }`

const blockActionClass =
  'min-w-16 shrink-0 border-l border-slate-200 px-3 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-brand-700 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-brand-200'

const blockBadgeClass =
  'grid h-8 min-w-8 shrink-0 place-items-center rounded border border-slate-200 bg-slate-50 px-1.5 font-display text-xs font-semibold tabular-nums text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'

export const open = ({ onStart, onClose } = {}) => {
  if (document.getElementById('custom-test')) return null

  const prefs = readPrefs()
  const initialSize = SIZES.includes(Number(prefs?.size)) ? Number(prefs.size) : DEFAULT_SIZE
  const initialMinutes = MINUTES.includes(Number(prefs?.minutes)) ? Number(prefs.minutes) : DEFAULT_MINUTES

  let size = initialSize
  let minutes = initialMinutes
  let hints = prefs?.hints !== false
  let bank = []
  let selected = new Set()
  let byId = new Map()
  let query = ''
  let searchClear = null
  let dialog = null
  let disposed = false

  const body = el('div', { class: 'min-h-0 flex-1 overflow-y-auto p-5' })
  const footer = el('div', {
    class: 'shrink-0 border-t border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900',
  })

  const close = () => dialog?.close()

  const title = el('h2', {
    id: 'custom-test-title',
    tabindex: '-1',
    class: 'font-display text-xl font-bold text-ink outline-none',
    text: 'Test a medida',
  })

  const header = el(
    'div',
    { class: 'dialog-header flex shrink-0 items-start justify-between gap-4 border-b border-slate-200 p-5 dark:border-slate-800' },
    el(
      'div',
      { class: 'min-w-0' },
      title,
      el('p', {
        class: 'mt-1 text-xs leading-relaxed text-slate-500',
        text: 'Elige cuántas preguntas, cuánto tiempo y de qué bloques salen.',
      }),
    ),
    closeButton(close),
  )

  dialog = openDialog({
    id: 'custom-test',
    labelledBy: 'custom-test-title',
    className:
      'flex max-h-[92vh] max-h-[92dvh] w-full flex-col overflow-hidden rounded-md bg-white shadow-lift animate-pop-in dark:bg-slate-900 sm:max-w-3xl',
    children: [header, body, footer],
    // A closed dialog must never receive the dataset build (the load can take
    // a while on a slow connection).
    onClose: () => {
      disposed = true
      onClose?.()
    },
  })

  const loadingView = () =>
    el('p', {
      role: 'status',
      class: 'py-10 text-center text-sm text-slate-500',
      text: 'Cargando el catálogo de preguntas…',
    })

  const errorView = () => {
    const retry = el('button', {
      type: 'button',
      'data-action': 'retry-load',
      class:
        'mt-4 inline-flex items-center gap-2 rounded bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-500',
      on: { click: () => start() },
      text: 'Reintentar',
    })
    mount(
      body,
      el(
        'div',
        { class: 'py-10 text-center', role: 'alert' },
        el('p', { class: 'text-sm font-semibold text-ink', text: 'No se pudo cargar el catálogo.' }),
        el('p', { class: 'mt-1 text-xs text-slate-500', text: 'Revisa tu conexión y vuelve a intentarlo.' }),
        retry,
      ),
    )
  }

  const build = () => {
    bank = questions()
    byId = new Map(bank.map((question) => [question.id, question]))
    selected = new Set(bank.map((question) => question.id))

    const allTopics = topics()
    const blockNodes = []

    const summary = el('p', { class: 'text-sm font-semibold text-ink', 'aria-live': 'polite', 'data-summary': 'true' })
    const resultLabel = el('p', { class: 'text-xs font-medium text-slate-500', 'aria-live': 'polite' })
    const resultActions = el('div', { class: 'hidden flex-wrap items-center gap-2' })
    const resultButtonClass =
      'rounded border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-brand-400 hover:bg-brand-50 hover:text-brand-700 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-slate-200 disabled:hover:bg-transparent disabled:hover:text-slate-600 dark:border-slate-700 dark:text-slate-300 dark:hover:border-brand-500 dark:hover:bg-brand-900/40 dark:hover:text-brand-200 dark:disabled:hover:border-slate-700 dark:disabled:hover:bg-transparent dark:disabled:hover:text-slate-300'
    const resultsSelect = el('button', {
      type: 'button',
      'data-action': 'select-results',
      class: resultButtonClass,
      text: 'Seleccionar resultados',
    })
    const resultsClear = el('button', {
      type: 'button',
      'data-action': 'clear-results',
      class: resultButtonClass,
      text: 'Quitar resultados',
    })

    const sizeButtons = SIZES.map((value) => {
      const button = el('button', {
        type: 'button',
        'data-size': String(value),
        'aria-pressed': String(value === size),
        class: pickClass(value === size),
        on: {
          click: () => {
            size = value
            savePrefs(size, minutes, hints)
            syncPickers()
            syncSummary()
          },
        },
        text: `${value} preguntas`,
      })
      return { value, button }
    })

    const minuteButtons = MINUTES.map((value) => {
      const button = el('button', {
        type: 'button',
        'data-minutes': String(value),
        'aria-pressed': String(value === minutes),
        class: pickClass(value === minutes),
        on: {
          click: () => {
            minutes = value
            savePrefs(size, minutes, hints)
            syncPickers()
            syncSummary()
          },
        },
        text: `${value} min`,
      })
      return { value, button }
    })

    const hintButtons = [true, false].map((value) => {
      const button = el('button', {
        type: 'button',
        'data-hints': String(value),
        'aria-pressed': String(value === hints),
        class: pickClass(value === hints),
        on: {
          click: () => {
            if (hints === value) return
            hints = value
            savePrefs(size, minutes, hints)
            syncPickers()
            syncSummary()
          },
        },
        text: value ? 'Con pistas' : 'Sin pistas',
      })
      return { value, button }
    })

    const syncPickers = () => {
      sizeButtons.forEach((entry) => {
        const on = entry.value === size
        if (entry.on === on) return
        entry.on = on
        entry.button.setAttribute('aria-pressed', String(on))
        entry.button.className = pickClass(on)
      })
      minuteButtons.forEach((entry) => {
        const on = entry.value === minutes
        if (entry.on === on) return
        entry.on = on
        entry.button.setAttribute('aria-pressed', String(on))
        entry.button.className = pickClass(on)
      })
      hintButtons.forEach((entry) => {
        const on = entry.value === hints
        if (entry.on === on) return
        entry.on = on
        entry.button.setAttribute('aria-pressed', String(on))
        entry.button.className = pickClass(on)
      })
    }

    const startLabel = el('span', { text: 'Empezar' })
    const startButton = el('button', {
      type: 'button',
      'data-action': 'start-custom',
      class:
        'inline-flex w-full min-w-28 items-center justify-center rounded bg-gradient-to-r from-brand-600 to-brand-500 px-4 py-2.5 text-sm font-semibold text-white shadow-lift transition hover:from-brand-500 hover:to-brand-400 active:translate-y-px active:brightness-95 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto',
      kids: [startLabel],
      on: {
        click: () => {
          if (!selected.size) return
          const ids = Array.from(selected)
          const config = {
            mode: 'custom',
            size,
            seconds: minutes * 60,
            hints,
            questionIds: ids,
            topics: Array.from(new Set(ids.map((id) => byId.get(id)?.topic).filter(Boolean))),
          }
          savePrefs(size, minutes, hints)
          close()
          onStart?.(config)
        },
      },
    })

    const syncSummary = () => {
      const total = selected.size
      const willUse = Math.min(size, total)
      const text = `${total} ${total === 1 ? 'pregunta seleccionada' : 'preguntas seleccionadas'} · el test tendrá ${willUse} ${willUse === 1 ? 'pregunta' : 'preguntas'} · ${minutes} min · ${hints ? 'con pistas' : 'sin pistas'}`
      if (summary.textContent !== text) summary.textContent = text
      const empty = total === 0
      if (startButton.disabled !== empty) startButton.disabled = empty
      if (startLabel.textContent !== 'Empezar') startLabel.textContent = 'Empezar'
      syncGlobalAction()
    }

    // The whole-block control and the global action share one wording rule.
    let globalButton = null
    const syncGlobalAction = () => {
      if (!globalButton) return
      const allOn = selected.size === bank.length
      const label = allOn ? 'Quitar todo' : 'Seleccionar todo'
      if (globalButton.textContent !== label) globalButton.textContent = label
      globalButton.setAttribute('aria-pressed', String(allOn))
    }

    const toggleQuestion = (id) => {
      if (selected.has(id)) selected.delete(id)
      else selected.add(id)
      syncAll()
    }

    const toggleBlock = (entry) => {
      const allOn = entry.rows.every((row) => selected.has(row.question.id))
      entry.rows.forEach((row) => {
        if (allOn) selected.delete(row.question.id)
        else selected.add(row.question.id)
      })
      syncAll()
    }

    const setExpanded = (entry, expanded) => {
      if (entry.expanded === expanded) return
      entry.expanded = expanded
      entry.questions.classList.toggle('hidden', !expanded)
      entry.head.setAttribute('aria-expanded', String(expanded))
      entry.chevron.classList.toggle('rotate-180', expanded)
      entry.head.className = blockToggleClass(expanded)
    }

    const syncAll = () => {
      blockNodes.forEach((entry) => {
        let on = 0
        entry.rows.forEach((row) => {
          const checked = selected.has(row.question.id)
          if (checked) on += 1
          if (row.on === checked) return
          row.on = checked
          row.button.setAttribute('aria-checked', String(checked))
          // Rebuilding the class must keep the search filter: a hidden row that
          // changes selection would otherwise reappear mid-search.
          row.button.className = `${questionRowClass(checked)}${row.hidden ? ' hidden' : ''}`
          row.check.className = checkClass(checked)
          row.checkIcon.style.opacity = checked ? '1' : '0'
        })
        const all = on === entry.rows.length
        const blockState = all ? 'all' : on === 0 ? 'none' : 'some'
        if (entry.on !== on) {
          entry.on = on
          entry.count.textContent = `${on}/${entry.rows.length}`
        }
        if (entry.blockState === blockState) return
        entry.blockState = blockState
        entry.select.textContent = all ? 'Quitar' : 'Todo'
        entry.select.setAttribute('aria-label', `${all ? 'Quitar' : 'Seleccionar'} todo el bloque ${entry.label}`)
        entry.select.setAttribute('aria-checked', all ? 'true' : on === 0 ? 'false' : 'mixed')
      })
      syncSummary()
    }

    const visibleRows = () => {
      const tokens = queryTokens(query)
      if (!tokens.length) return []
      const rows = []
      blockNodes.forEach((entry) => {
        entry.rows.forEach((row) => {
          if (matchesText(row.haystack, tokens)) rows.push(row)
        })
      })
      return rows
    }

    const applyFilter = () => {
      const tokens = queryTokens(query)
      const needle = tokens.length > 0
      let visible = 0
      blockNodes.forEach((entry) => {
        let matches = 0
        entry.rows.forEach((row) => {
          const match = !needle || matchesText(row.haystack, tokens)
          const hide = !match
          if (row.hidden !== hide) {
            row.hidden = hide
            row.button.classList.toggle('hidden', hide)
          }
          if (match) matches += 1
        })
        const hideBlock = needle && matches === 0
        if (entry.hidden !== hideBlock) {
          entry.hidden = hideBlock
          entry.node.classList.toggle('hidden', hideBlock)
        }
        setExpanded(entry, needle && matches > 0)
        visible += matches
      })
      resultActions.classList.toggle('hidden', !needle)
      resultActions.classList.toggle('flex', needle)
      // With a filter on, the result buttons own the selection; the global
      // "select/clear everything" would read as applying to the results.
      if (globalButton) globalButton.classList.toggle('hidden', needle)
      resultsSelect.disabled = visible === 0
      resultsClear.disabled = visible === 0
      if (searchClear) searchClear.hidden = !needle
      const label = !needle
        ? ''
        : visible === 0
          ? 'Ninguna pregunta coincide con la búsqueda.'
          : `${visible} ${visible === 1 ? 'pregunta coincide' : 'preguntas coinciden'} con la búsqueda.`
      if (resultLabel.textContent !== label) resultLabel.textContent = label
    }

    const searchInput = el('input', {
      type: 'search',
      'data-action': 'search',
      'aria-label': 'Filtrar preguntas',
      placeholder: 'Buscar por número, enunciado, opción o regla…',
      autocomplete: 'off',
      class:
        'search-input min-h-11 w-full rounded border border-slate-200 bg-white py-2.5 pl-3.5 pr-12 text-sm text-ink shadow-sm outline-none transition placeholder:text-slate-500 focus:border-brand-500 focus:ring-2 focus:ring-brand-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-brand-500 dark:focus:ring-brand-900',
      on: {
        input: (event) => {
          query = event?.target?.value || ''
          applyFilter()
        },
      },
    })

    searchClear = el('button', {
      type: 'button',
      'data-action': 'clear-search',
      'aria-label': 'Borrar búsqueda',
      hidden: true,
      class:
        'group absolute right-0 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full text-slate-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 dark:text-slate-500 dark:focus-visible:outline-brand-300',
      on: {
        click: () => {
          searchInput.value = ''
          query = ''
          applyFilter()
          searchInput.focus()
        },
      },
      kids: [
        el(
          'span',
          {
            class:
              'grid h-8 w-8 place-items-center rounded-full transition-colors group-hover:bg-slate-100 group-hover:text-slate-600 group-focus-visible:bg-slate-100 dark:group-hover:bg-slate-800 dark:group-hover:text-slate-200 dark:group-focus-visible:bg-slate-800',
          },
          icon('close', 'h-3.5 w-3.5'),
        ),
      ],
    })
    const searchField = el('div', { class: 'relative' }, searchInput, searchClear)

    resultsSelect.addEventListener('click', () => {
      const needle = normalizeQuery(query)
      if (!needle) return
      visibleRows().forEach((row) => selected.add(row.question.id))
      syncAll()
    })
    resultsClear.addEventListener('click', () => {
      const needle = normalizeQuery(query)
      if (!needle) return
      visibleRows().forEach((row) => selected.delete(row.question.id))
      syncAll()
    })

    globalButton = el('button', {
      type: 'button',
      'data-action': 'toggle-all-custom',
      'aria-pressed': 'false',
      class:
        'rounded border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 transition hover:border-brand-400 hover:bg-brand-50 hover:text-brand-700 active:translate-y-px dark:border-slate-700 dark:text-slate-300 dark:hover:border-brand-500 dark:hover:bg-brand-900/40 dark:hover:text-brand-200',
      on: {
        click: () => {
          const allOn = selected.size === bank.length
          selected = allOn ? new Set() : new Set(bank.map((question) => question.id))
          syncAll()
        },
      },
      text: 'Quitar todo',
    })

    const questionsByTopic = new Map()
    bank.forEach((question) => {
      const list = questionsByTopic.get(question.topic)
      if (list) list.push(question)
      else questionsByTopic.set(question.topic, [question])
    })

    const blockSection = allTopics
      .map((topic) => {
        const blockQuestions = questionsByTopic.get(topic.id) || []
        if (!blockQuestions.length) return null

        const label = topic.label
        const blockId = `custom-block-${topic.id}`
        const chevron = icon('arrow-down', 'h-4 w-4 shrink-0 text-slate-400 transition-transform')
        const count = el('span', { class: 'shrink-0 text-xs font-semibold tabular-nums text-slate-500' })
        const head = el(
          'button',
          {
            type: 'button',
            'data-block-toggle': topic.id,
            'aria-expanded': 'false',
            'aria-controls': blockId,
            class: blockToggleClass(false),
            on: { click: () => setExpanded(entry, !entry.expanded) },
          },
          el('span', { class: blockBadgeClass, text: topic.id }),
          el(
            'span',
            { class: 'min-w-0 flex-1' },
            el('span', { class: 'block text-sm font-semibold leading-snug text-ink', text: label }),
            count,
          ),
          chevron,
        )

        const select = el('button', {
          type: 'button',
          role: 'checkbox',
          'aria-checked': 'true',
          'data-block-select': topic.id,
          class: blockActionClass,
          text: 'Nada',
          on: {
            click: () => {
              toggleBlock(entry)
            },
          },
        })

        const rows = blockQuestions.map((question) => {
          const checkIcon = icon('check', 'h-3.5 w-3.5 text-white')
          const check = el('span', { class: checkClass(true), kids: [checkIcon] })
          const button = el(
            'button',
            {
              type: 'button',
              role: 'checkbox',
              'aria-checked': 'true',
              'data-question-id': question.id,
              class: questionRowClass(true),
              on: { click: () => toggleQuestion(question.id) },
            },
            el('span', {
              class: 'inline-flex h-[18px] shrink-0 items-center rounded bg-slate-100 px-1.5 font-display text-xs font-semibold leading-none text-slate-600 dark:bg-slate-700 dark:text-slate-200',
              text: question.id,
            }),
            el('span', { class: 'flex-1 text-[13px] leading-snug text-slate-700 dark:text-slate-200', text: question.text }),
            check,
          )
          return { question, button, check, checkIcon, on: true, hidden: false, haystack: searchText(question, label) }
        })

        const questionsHost = el('div', { id: blockId, class: 'hidden space-y-1.5 border-t border-slate-200 p-2.5 dark:border-slate-700' }, rows.map((row) => row.button))

        const node = el(
          'div',
          { class: 'overflow-hidden rounded border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900' },
          el('div', { class: 'flex items-stretch' }, head, select),
          questionsHost,
        )

        const entry = {
          topic,
          label,
          node,
          head,
          select,
          count,
          chevron,
          questions: questionsHost,
          rows,
          expanded: false,
          hidden: false,
          on: -1,
          blockState: null,
        }
        blockNodes.push(entry)
        return node
      })
      .filter(Boolean)

    // Document order inside the modal: counts, time, search, blocks, footer.
    mount(
      body,
      el(
        'div',
        { class: 'space-y-6' },
        el(
          'section',
          null,
          el('h3', { class: 'font-display text-sm font-semibold text-ink', text: 'Preguntas' }),
          el(
            'div',
            { class: 'mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4', role: 'group', 'aria-label': 'Preguntas del test' },
            sizeButtons.map((entry) => entry.button),
          ),
          el('p', {
            class: 'mt-1.5 text-xs leading-relaxed text-slate-500',
            text: 'El test baraja las preguntas marcadas; si marcas menos que el tamaño, usa todas.',
          }),
        ),
        el(
          'section',
          null,
          el('h3', { class: 'font-display text-sm font-semibold text-ink', text: 'Duración' }),
          el('p', { class: 'text-xs text-slate-500', text: 'Al llegar a cero, el test se entrega solo.' }),
          el('p', {
            class: 'mt-0.5 text-xs text-slate-500',
            text: `Se aprueba con el ${PASS_PERCENT}% de los puntos o más. Cada acierto suma 1 y cada fallo resta 1.`,
          }),
          el(
            'div',
            { class: 'mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4', role: 'group', 'aria-label': 'Tiempo del test' },
            minuteButtons.map((entry) => entry.button),
          ),
        ),
        el(
          'section',
          null,
          el('h3', { class: 'font-display text-sm font-semibold text-ink', text: 'Pistas del reglamento' }),
          el('p', {
            class: 'text-xs text-slate-500',
            text: 'Con pistas, cada pregunta puede abrir las directrices que cita el catálogo.',
          }),
          el(
            'div',
            { class: 'mt-2 grid grid-cols-2 gap-2 sm:max-w-md', role: 'group', 'aria-label': 'Pistas del test' },
            hintButtons.map((entry) => entry.button),
          ),
        ),
        el(
          'section',
          null,
          el('div', { class: 'flex flex-wrap items-end justify-between gap-2' }, [
            el('h3', { class: 'font-display text-sm font-semibold text-ink', text: 'Bloques y preguntas' }),
            globalButton,
          ]),
          // Sticky so the filter stays reachable while the 432 questions scroll.
          el(
            'div',
            {
              class:
                'sticky top-0 z-20 -mx-5 mt-3 border-b border-slate-200/80 bg-white/95 px-5 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 sm:-mx-6 sm:px-6',
            },
            searchField,
            el('div', { class: 'mt-2 flex flex-wrap items-center justify-between gap-2' }, [
              resultLabel,
              (resultActions.append(resultsSelect, resultsClear), resultActions),
            ]),
          ),
          el('div', { class: 'mt-3 space-y-2' }, blockSection),
        ),
      ),
    )

    mount(
      footer,
      el(
        'div',
        { class: 'flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between' },
        summary,
        el(
          'div',
          { class: 'flex flex-col gap-2 sm:flex-row sm:items-center' },
          el('button', {
            type: 'button',
            'data-action': 'cancel-custom',
            class:
              'inline-flex w-full min-w-28 items-center justify-center rounded border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 sm:w-auto',
            on: { click: close },
            text: 'Cancelar',
          }),
          startButton,
        ),
      ),
    )

    syncPickers()
    syncAll()
    applyFilter()
    // Focus the title, not the search input: autofocusing a search field opens
    // the mobile keyboard and hides the size/time pickers.
    title.focus?.()
  }

  const start = () => {
    if (disposed) return
    mount(body, loadingView())
    mount(footer, null)
    load()
      .then(() => {
        if (!disposed) build()
      })
      .catch(() => {
        if (!disposed) errorView()
      })
  }

  start()
  return { close }
}
