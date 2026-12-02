import { load, questions, topics } from './data.js'
import { el, icon, mount } from './render.js'
import { closeButton, open as openDialog } from './dialog.js'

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

// Every word must appear somewhere in the question: id, statement, options or
// block label. That keeps "portero area" narrowing instead of widening.
export const matchesQuestion = (question, query, blockLabel = '') => {
  const tokens = normalizeQuery(query).split(/\s+/).filter(Boolean)
  if (!tokens.length) return true
  const haystack = normalizeQuery(
    [question.id, question.text, blockLabel, ...(question.options || []).map((option) => option.text)].join(' '),
  )
  return tokens.every((token) => haystack.includes(token))
}

const readPrefs = () => {
  try {
    const parsed = JSON.parse(globalThis.localStorage?.getItem(PREFS_KEY) || 'null')
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

const savePrefs = (size, minutes) => {
  try {
    globalThis.localStorage?.setItem(PREFS_KEY, JSON.stringify({ v: 1, size, minutes }))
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
  `option flex w-full items-start gap-3 rounded border px-3 py-2.5 text-left ${
    on
      ? 'border-brand-500 bg-brand-50/80 dark:border-brand-500 dark:bg-brand-900/30'
      : 'border-slate-200 bg-white hover:border-brand-300 dark:border-slate-700 dark:bg-slate-800/40'
  }`

const checkClass = (on) =>
  `mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded border-2 transition ${
    on ? 'border-brand-600 bg-brand-600' : 'border-slate-300 bg-transparent dark:border-slate-600'
  }`

const blockToggleClass = (expanded) =>
  `flex flex-1 items-center gap-3 px-3 py-3 text-left outline-none transition focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-600 ${
    expanded ? 'bg-slate-50/80 dark:bg-slate-800/60' : ''
  }`

const blockActionClass =
  'shrink-0 border-l border-slate-200 px-3 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-brand-700 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-brand-200'

const blockBadgeClass =
  'grid h-8 min-w-8 shrink-0 place-items-center rounded border border-slate-200 bg-slate-50 px-1.5 font-mono text-xs font-semibold tabular-nums text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'

export const open = ({ onStart, onClose } = {}) => {
  if (document.getElementById('custom-test')) return null

  const prefs = readPrefs()
  const initialSize = SIZES.includes(Number(prefs?.size)) ? Number(prefs.size) : DEFAULT_SIZE
  const initialMinutes = MINUTES.includes(Number(prefs?.minutes)) ? Number(prefs.minutes) : DEFAULT_MINUTES

  let size = initialSize
  let minutes = initialMinutes
  let bank = []
  let selected = new Set()
  let byId = new Map()
  let query = ''
  let dialog = null

  const body = el('div', { class: 'min-h-0 flex-1 overflow-y-auto p-5 sm:p-6' })
  const footer = el('div', {
    class: 'shrink-0 border-t border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:px-6',
  })

  const close = () => dialog?.close()

  const header = el(
    'div',
    { class: 'flex shrink-0 items-start justify-between gap-4 border-b border-slate-200 p-5 dark:border-slate-800 sm:px-6' },
    el(
      'div',
      { class: 'min-w-0' },
      el('h2', { id: 'custom-test-title', class: 'font-display text-xl font-bold text-ink', text: 'Test a medida' }),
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
      'flex max-h-[92vh] w-full flex-col overflow-hidden rounded-md bg-white shadow-lift animate-pop-in dark:bg-slate-900 sm:max-w-3xl',
    children: [header, body, footer],
    onClose,
  })

  const loadingView = () =>
    el('p', { class: 'py-10 text-center text-sm text-slate-500', text: 'Cargando el catálogo de preguntas…' })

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
        { class: 'py-10 text-center' },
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
    const resultsSelect = el('button', {
      type: 'button',
      'data-action': 'select-results',
      class:
        'rounded border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-brand-400 hover:bg-brand-50 hover:text-brand-700 dark:border-slate-700 dark:text-slate-300 dark:hover:border-brand-500 dark:hover:bg-brand-900/40 dark:hover:text-brand-200',
      text: 'Seleccionar resultados',
    })
    const resultsClear = el('button', {
      type: 'button',
      'data-action': 'clear-results',
      class:
        'rounded border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-brand-400 hover:bg-brand-50 hover:text-brand-700 dark:border-slate-700 dark:text-slate-300 dark:hover:border-brand-500 dark:hover:bg-brand-900/40 dark:hover:text-brand-200',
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
            syncPickers()
            syncSummary()
          },
        },
        text: `${value} min`,
      })
      return { value, button }
    })

    const syncPickers = () => {
      sizeButtons.forEach(({ value, button }) => {
        const on = value === size
        button.setAttribute('aria-pressed', String(on))
        button.className = pickClass(on)
      })
      minuteButtons.forEach(({ value, button }) => {
        const on = value === minutes
        button.setAttribute('aria-pressed', String(on))
        button.className = pickClass(on)
      })
    }

    const countSelected = () => {
      let total = 0
      blockNodes.forEach((entry) => {
        total += entry.rows.filter((row) => selected.has(row.question.id)).length
      })
      return total
    }

    const startLabel = el('span', { text: 'Empezar test a medida' })
    const startButton = el('button', {
      type: 'button',
      'data-action': 'start-custom',
      class:
        'group inline-flex w-full items-center justify-center gap-2 rounded bg-gradient-to-r from-brand-600 to-brand-500 px-6 py-3 text-sm font-semibold text-white shadow-lift transition hover:-translate-y-0.5 hover:from-brand-500 hover:to-brand-400 active:translate-y-0 active:brightness-95 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0',
      kids: [startLabel],
      on: {
        click: () => {
          if (!selected.size) return
          const ids = Array.from(selected)
          const config = {
            mode: 'custom',
            size,
            seconds: minutes * 60,
            questionIds: ids,
            topics: Array.from(new Set(ids.map((id) => byId.get(id)?.topic).filter(Boolean))),
          }
          savePrefs(size, minutes)
          close()
          onStart?.(config)
        },
      },
    })

    const syncSummary = () => {
      const total = countSelected()
      const willUse = Math.min(size, total)
      summary.textContent = `${total} ${total === 1 ? 'pregunta seleccionada' : 'preguntas seleccionadas'} · el test tendrá ${willUse} ${willUse === 1 ? 'pregunta' : 'preguntas'}`
      startButton.disabled = total === 0
      startLabel.textContent = total ? 'Empezar test a medida' : 'Selecciona al menos una pregunta'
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
          row.button.className = questionRowClass(checked)
          row.check.className = checkClass(checked)
          row.checkIcon.style.opacity = checked ? '1' : '0'
        })
        const all = on === entry.rows.length
        entry.count.textContent = `${on}/${entry.rows.length}`
        entry.select.textContent = all ? 'Nada' : 'Todo'
        entry.select.setAttribute('aria-label', `${all ? 'Quitar' : 'Seleccionar'} todo el bloque ${entry.label}`)
        entry.select.setAttribute('aria-checked', all ? 'true' : on === 0 ? 'false' : 'mixed')
      })
      syncSummary()
    }

    const visibleRows = () => {
      const needle = normalizeQuery(query)
      if (!needle) return []
      const rows = []
      blockNodes.forEach((entry) => {
        entry.rows.forEach((row) => {
          if (matchesQuestion(row.question, needle, entry.label)) rows.push(row)
        })
      })
      return rows
    }

    const applyFilter = () => {
      const needle = normalizeQuery(query)
      let visible = 0
      blockNodes.forEach((entry) => {
        let matches = 0
        entry.rows.forEach((row) => {
          const match = !needle || matchesQuestion(row.question, needle, entry.label)
          row.button.classList.toggle('hidden', !match)
          if (match) matches += 1
        })
        entry.node.classList.toggle('hidden', needle ? matches === 0 : false)
        if (needle) {
          if (matches > 0) setExpanded(entry, true)
        } else {
          setExpanded(entry, false)
        }
        visible += matches
      })
      resultActions.classList.toggle('hidden', !needle)
      resultsSelect.disabled = visible === 0
      resultsClear.disabled = visible === 0
      resultLabel.textContent = !needle
        ? ''
        : visible === 0
          ? 'Ninguna pregunta coincide con la búsqueda.'
          : `${visible} ${visible === 1 ? 'pregunta coincide' : 'preguntas coinciden'} con la búsqueda.`
    }

    const searchInput = el('input', {
      type: 'search',
      'data-action': 'search',
      'aria-label': 'Filtrar preguntas',
      placeholder: 'Buscar por número, enunciado u opción…',
      autocomplete: 'off',
      class:
        'w-full rounded border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-ink shadow-sm outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-brand-500 dark:focus:ring-brand-900',
      on: {
        input: (event) => {
          query = event?.target?.value || ''
          applyFilter()
        },
      },
    })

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

    const blockSection = allTopics
      .map((topic) => {
        const blockQuestions = bank.filter((question) => question.topic === topic.id)
        if (!blockQuestions.length) return null

        const label = topic.label
        const blockId = `custom-block-${topic.id}`
        const chevron = icon('arrow-down', 'h-4 w-4 shrink-0 text-slate-400 transition-transform')
        const count = el('span', { class: 'shrink-0 text-[11px] font-semibold tabular-nums text-slate-500' })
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
          el('span', { class: blockBadgeClass, text: topic.id === 'SAR' ? 'ZC' : topic.id }),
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
              class: 'mt-0.5 shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-600 dark:bg-slate-700 dark:text-slate-200',
              text: question.id,
            }),
            el('span', { class: 'flex-1 text-[13px] leading-snug text-slate-700 dark:text-slate-200', text: question.text }),
            check,
          )
          return { question, button, check, checkIcon, on: true }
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
          el('div', { class: 'mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4' }, sizeButtons.map((entry) => entry.button)),
        ),
        el(
          'section',
          null,
          el('h3', { class: 'font-display text-sm font-semibold text-ink', text: 'Tiempo para hacerlo' }),
          el('p', { class: 'text-xs text-slate-500', text: 'Al llegar a cero el test se entrega solo, como en el examen.' }),
          el('div', { class: 'mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4' }, minuteButtons.map((entry) => entry.button)),
        ),
        el(
          'section',
          null,
          el('div', { class: 'flex flex-wrap items-end justify-between gap-2' }, [
            el('h3', { class: 'font-display text-sm font-semibold text-ink', text: 'Bloques y preguntas' }),
            globalButton,
          ]),
          el('div', { class: 'relative mt-3' }, searchInput),
          el('div', { class: 'mt-2 flex flex-wrap items-center justify-between gap-2' }, [
            resultLabel,
            (resultActions.append(resultsSelect, resultsClear), resultActions),
          ]),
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
              'rounded border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800',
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
    searchInput.focus?.()
  }

  const start = () => {
    mount(body, loadingView())
    mount(footer, null)
    load()
      .then(() => build())
      .catch(() => errorView())
  }

  start()
  return { close }
}
