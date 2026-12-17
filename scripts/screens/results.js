/**
 * Results screen: pass/fail hero with an animated score ring, action bar
 * (PDF, retry, new test) and a filterable per-question review with hints.
 */
import { chips, rulesUrl, topicLabel, topics } from '../data.js'
import { append, clear, el, icon, mount as mountChildren } from '../render.js'
import { PASS_PERCENT, STATUS } from '../scoring.js'
import { createReadingIsland } from '../reading.js'

const CIRCUMFERENCE = 2 * Math.PI * 54

// Pill copy per classification. The classification itself is computed once in
// scoring.js, so the stats history and this screen can never disagree.
const STATUS_PILL = {
  correct: {
    label: 'Acertada',
    icon: 'check',
    tone: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    textTone: 'text-emerald-700 dark:text-emerald-300',
  },
  unanswered: {
    label: 'Sin responder',
    icon: 'dash',
    tone: 'bg-slate-100 text-slate-600 dark:bg-slate-700/60 dark:text-slate-200',
    textTone: 'text-slate-500 dark:text-slate-400',
  },
  wrong: {
    label: 'Fallada',
    icon: 'x',
    tone: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
    textTone: 'text-rose-700 dark:text-rose-300',
  },
  partial: {
    label: 'Parcial',
    icon: 'alert',
    tone: 'bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200',
    textTone: 'text-amber-700 dark:text-amber-300',
  },
}

// Option row states in the review list. "missed" is a correct answer the user
// never picked: amber with an alert so it never reads as a hit. Rows stay flat
// like the study pages: tinted rows and display letters, no boxed badges.
const OPTION_STATE = {
  hit: {
    tone: 'bg-emerald-50/70 dark:bg-emerald-950/30',
    letter: 'text-emerald-700 dark:text-emerald-300',
    text: 'font-medium text-slate-800 dark:text-emerald-50',
    icon: 'check',
    iconCls: 'text-emerald-600 dark:text-emerald-300',
  },
  missed: {
    tone: 'bg-amber-50/70 dark:bg-amber-950/30',
    letter: 'text-amber-700 dark:text-amber-300',
    text: 'font-medium text-slate-800 dark:text-amber-50',
    icon: 'alert',
    iconCls: 'text-amber-700 dark:text-amber-300',
  },
  wrong: {
    tone: 'bg-rose-50/70 dark:bg-rose-950/30',
    letter: 'text-rose-700 dark:text-rose-300',
    text: 'font-medium text-slate-800 dark:text-rose-50',
    icon: 'x',
    iconCls: 'text-rose-600 dark:text-rose-300',
  },
  plain: {
    tone: '',
    letter: 'text-slate-500 dark:text-slate-400',
    text: 'text-slate-600 dark:text-slate-300',
    icon: null,
    iconCls: null,
  },
}

const PRIMARY_CLASS =
  'group inline-flex items-center justify-center gap-2 rounded bg-gradient-to-r from-brand-600 to-brand-500 px-5 py-3 text-sm font-semibold text-white shadow-lift transition hover:-translate-y-0.5 active:translate-y-0 active:brightness-95 disabled:cursor-wait disabled:opacity-70 disabled:hover:translate-y-0'
const SECONDARY_CLASS =
  'inline-flex items-center justify-center gap-2 rounded border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:border-brand-300 hover:bg-slate-50 hover:text-brand-700 active:translate-y-px disabled:cursor-wait disabled:opacity-60'
const DANGER_CLASS =
  'inline-flex items-center justify-center gap-2 rounded border border-rose-300 bg-rose-50 px-5 py-3 text-sm font-semibold text-rose-800 transition hover:bg-rose-100 active:translate-y-px dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200 dark:hover:bg-rose-950/60'

const reviewCard = (result) => {
  const question = result.question
  const status = STATUS_PILL[result.status] || STATUS_PILL[STATUS.unanswered]

  const optionRows = question.options.map((option) => {
    const inKey = question.answer.includes(option.letter)
    const picked = result.selected.includes(option.letter)
    const state = OPTION_STATE[inKey && picked ? 'hit' : inKey ? 'missed' : picked ? 'wrong' : 'plain']
    return el(
      'li',
      { class: `flex items-baseline gap-3 rounded px-2 -mx-2 py-2 ${state.tone}` },
      el('span', {
        class: `w-4 shrink-0 font-display text-sm font-semibold ${state.letter}`,
        text: option.letter,
      }),
      el('span', { class: `question-option flex-1 ${state.text}`, text: option.text }),
      state.icon ? icon(state.icon, `mt-1.5 h-4 w-4 shrink-0 self-start ${state.iconCls}`) : null,
    )
  })

  const referenceClass =
    'font-display underline decoration-slate-300 decoration-1 underline-offset-2 transition hover:text-brand-700 hover:decoration-brand-400 dark:decoration-slate-600 dark:hover:text-brand-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 dark:focus-visible:outline-brand-300'
  const references = []
  chips(question).forEach((chip, index) => {
    if (index) references.push(', ')
    const label = chip.label.replace(/^Regla\s+/, '')
    const chapter = String(chip.raw || '').match(/^(\d{1,2})\s*[:.]/)?.[1]
    const href = chapter ? `/reglas/${Number(chapter)}/` : rulesUrl(chip.page)
    if (!href) {
      references.push(el('span', { text: label }))
      return
    }
    const external = href.endsWith('.pdf') || href.includes('.pdf#')
    references.push(
      el('a', {
        class: referenceClass,
        href,
        'aria-label': chip.label,
        ...(external ? { target: '_blank', rel: 'noopener' } : {}),
        text: label,
      }),
    )
  })

  return el(
    'article',
    {
      class: 'review-card relative rounded-md border border-slate-200 bg-white p-4 shadow-card dark:border-slate-800 sm:p-5',
    },
    el(
      'div',
      { class: 'md:grid md:grid-cols-[minmax(0,1fr)_12rem] md:items-start md:gap-x-8 lg:grid-cols-[minmax(0,1fr)_15rem]' },
      el(
        'div',
        { class: 'min-w-0' },
        el(
          'div',
          { class: 'flex flex-wrap items-center gap-2.5' },
          el('span', {
            class: `inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${status.tone}`,
            kids: [icon(status.icon, 'h-3.5 w-3.5'), status.label],
          }),
          el('span', {
            class: 'font-display text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400',
            text: question.id,
          }),
          el('span', { class: 'text-slate-300 dark:text-slate-600', 'aria-hidden': 'true', text: '·' }),
          el('span', {
            class: 'text-xs text-slate-500 dark:text-slate-400',
            text: topicLabel(question.topic),
          }),
        ),
        el('h3', {
          class: 'question-prompt mt-1.5 max-w-[62ch] font-medium text-ink dark:text-slate-100',
          text: question.text,
        }),
        el('ol', { class: 'mt-3 max-w-[68ch] divide-y divide-slate-100 dark:divide-slate-800', kids: optionRows }),
      ),
      el(
        'aside',
        { class: 'mt-4 border-t border-slate-100 pt-3 dark:border-slate-800 md:mt-0 md:border-t-0 md:pt-0' },
        el(
          'dl',
          { class: 'flex flex-wrap items-baseline gap-x-5 gap-y-2 md:flex-col md:items-start md:gap-y-4' },
          el(
            'div',
            null,
            el('dt', { class: 'text-xs text-slate-500 dark:text-slate-400', text: 'Respuesta correcta' }),
            el('dd', {
              class: 'mt-1 font-display text-2xl font-bold leading-none text-emerald-700 dark:text-emerald-300',
              text: question.answer.join(', '),
            }),
          ),
          el(
            'div',
            { class: 'min-w-0' },
            el('dt', { class: 'text-xs text-slate-500 dark:text-slate-400', text: 'Reglas' }),
            el(
              'dd',
              { class: 'mt-1 min-w-0 text-[13px] leading-relaxed text-slate-600 dark:text-slate-300' },
              references,
            ),
          ),
        ),
      ),
    ),
  )
}

export const mount = (node, options) => {
  const { report, config, onDownload, onRetry, onRetryFailed, onNew } = options
  // A negative net score is reported as 0; the misses line carries the detail.
  const shownScore = Math.max(0, report.score)
  const negative = report.score < 0
  const wrongPicks = report.wrongPicks || 0
  const statusCount = (status) => report.results.filter((result) => result.status === status).length
  // One vocabulary for "did not ace it": the shared status, not a second rule.
  const failedCount = report.total - statusCount(STATUS.correct)
  // A failed attempt opens on its misses: reviewing them is the study moment.
  let filter = 'all'
  if (!report.passed) {
    if (statusCount(STATUS.wrong)) filter = 'wrong'
    else if (statusCount(STATUS.partial)) filter = 'partial'
    else if (statusCount(STATUS.unanswered)) filter = 'unanswered'
  }

  const ringStroke = el('circle', {
    class: `ring-progress ${report.passed ? 'stroke-emerald-600 dark:stroke-emerald-400' : 'stroke-rose-600 dark:stroke-rose-400'}`,
    cx: '60',
    cy: '60',
    r: '54',
    fill: 'none',
    'stroke-width': '10',
    'stroke-linecap': 'round',
    'stroke-dasharray': String(CIRCUMFERENCE),
    'stroke-dashoffset': String(CIRCUMFERENCE),
  })

  const listHost = el('div', { class: 'review-list space-y-3' })
  const tabNodes = []
  const cards = []
  let shown = {}

  const matches = (result) => {
    if (filter === 'all') return true
    return result.status === filter
  }

  const cardAt = (position) => {
    if (!cards[position]) cards[position] = reviewCard(report.results[position])
    return cards[position]
  }

  // Cards are built once and re-attached, so filtering neither rebuilds nor
  // re-animates the cards already on screen; only newly revealed ones fade in.
  const renderList = () => {
    const nextShown = {}
    let fresh = 0
    const nodes = []
    report.results.forEach((result, index) => {
      if (!matches(result)) return
      const card = cardAt(index)
      if (!shown[index]) {
        const delay = Math.min(fresh * 30, 300)
        fresh += 1
        card.style.animationDelay = `${delay}ms`
        card.classList.add('animate-fade-up')
        setTimeout(() => card.classList.remove('animate-fade-up'), delay + 550)
      }
      nextShown[index] = true
      nodes.push(card)
    })
    shown = nextShown
    clear(listHost)
    append(
      listHost,
      nodes.length
        ? nodes
        : [el('p', { class: 'rounded-md border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500', text: 'No hay preguntas en esta categoría.' })],
    )
    listHost.classList.toggle('is-long', nodes.length >= 12)
  }

  const tabClass = (active) =>
    `rounded px-4 py-2 text-sm font-semibold transition ${
      active ? 'bg-brand-600 text-white shadow-card' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
    }`

  const buildTab = (key, label, count) => {
    const active = key === filter
    const button = el('button', {
      type: 'button',
      'data-filter': key,
      'aria-pressed': String(active),
      class: tabClass(active),
      on: {
        click: () => {
          filter = key
          tabNodes.forEach((tab) => {
            const on = tab.key === filter
            tab.button.className = tabClass(on)
            tab.button.setAttribute('aria-pressed', String(on))
          })
          renderList()
        },
      },
      kids: [`${label} `, el('span', { class: 'font-display text-xs font-semibold tabular-nums opacity-70', text: String(count) })],
    })
    tabNodes.push({ key, button })
    return button
  }

  const topicIds = config.topics
  const topicSummary =
    topicIds.length === topics().length
      ? 'Todos los temas'
      : topicIds.length <= 4
        ? topicIds.map((id) => topicLabel(id)).join(', ')
        : `${topicIds.length} temas seleccionados`
  const elapsedLabel =
    report.elapsedTime !== undefined
      ? `${Math.floor(report.elapsedTime / 60)}m ${report.elapsedTime % 60}s`
      : null
  const modeLabel =
    config.mode === 'exam'
      ? 'Examen'
      : config.mode === 'custom'
        ? `A medida · ${Math.round((config.seconds || 0) / 60)} min`
        : 'Práctica'
  const resultStats = [
    { label: 'Preguntas', value: String(report.total) },
    { label: 'Modo', value: modeLabel },
    ...(config.mode === 'custom'
      ? [{ label: 'Pistas', value: config.hints === false ? 'Sin pistas' : 'Con pistas' }]
      : []),
    { label: 'Temas', value: topicSummary },
    { label: 'Mínimo', value: `${report.required} puntos` },
    ...(elapsedLabel ? [{ label: 'Tiempo', value: elapsedLabel }] : []),
    {
      label: 'Fecha',
      value: new Date().toLocaleDateString('es-ES', { day: '2-digit', month: 'long', year: 'numeric' }),
    },
  ]

  // Fail: studying the misses is the primary action. Pass: the record (PDF) is.
  const downloadLabel = el('span', { text: 'Descargar PDF' })
  const downloadButton = el(
    'button',
    {
      type: 'button',
      class: report.passed ? PRIMARY_CLASS : SECONDARY_CLASS,
      'data-action': 'download',
      on: {
        click: () => {
          if (downloadButton.disabled) return
          downloadButton.disabled = true
          downloadButton.setAttribute('aria-busy', 'true')
          downloadLabel.textContent = 'Generando PDF…'
          // The PDF generator is fetched on demand, so the button owns the
          // wait state and is restored whether the fetch succeeds or fails.
          onDownload(() => {
            downloadButton.disabled = false
            downloadButton.removeAttribute('aria-busy')
            downloadLabel.textContent = 'Descargar PDF'
          })
        },
      },
      kids: [icon('download', 'h-4 w-4'), downloadLabel],
    },
  )

  // An exam is a one-shot attempt: no repeating it, in whole or in parts.
  const retryButton =
    config.mode === 'exam'
      ? null
      : el(
        'button',
        {
          type: 'button',
          class: SECONDARY_CLASS,
          'data-action': 'retry',
          on: { click: onRetry },
          kids: [icon('refresh', 'h-4 w-4'), 'Repetir test'],
        },
      )

  const newButton = el(
    'button',
    {
      type: 'button',
      class: SECONDARY_CLASS,
      'data-action': 'new',
      on: { click: onNew },
      kids: [icon('plus', 'h-4 w-4'), 'Nuevo test'],
    },
  )

  let retryFailedButton = null
  if (failedCount && config.mode !== 'exam') {
    retryFailedButton = el('button', {
      type: 'button',
      class: report.passed ? DANGER_CLASS : PRIMARY_CLASS,
      'data-action': 'retry-failed',
      on: { click: onRetryFailed },
      kids: [
        icon('refresh', 'h-4 w-4'),
        'Repetir fallos',
      ],
    })
  }

  const hero = el(
    'section',
    {
      class: `relative overflow-hidden rounded-md border p-6 shadow-lift sm:p-8 animate-fade-up ${
        report.passed
          ? 'border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-teal-50/70 dark:border-emerald-900 dark:from-emerald-950 dark:via-slate-900 dark:to-slate-950'
          : 'border-rose-200 bg-gradient-to-br from-rose-50 via-white to-orange-50/60 dark:border-rose-900 dark:from-rose-950 dark:via-slate-900 dark:to-slate-950'
      }`,
    },
    el(
      'div',
      // The three-column hero (ring · copy · actions) needs real width for the
      // display headline; below lg it stacks, which is also the better reading
      // order on tablets.
      { class: 'relative flex flex-col items-center gap-6 px-3 lg:flex-row lg:gap-8 lg:pr-0' },
      el(
        'div',
        { class: 'relative h-44 w-44 shrink-0' },
        el(
          'svg',
          { viewBox: '0 0 120 120', class: 'h-44 w-44 -rotate-90' },
          el('circle', {
            cx: '60',
            cy: '60',
            r: '54',
            fill: 'none',
            class: 'stroke-slate-200 dark:stroke-slate-700',
            'stroke-width': '10',
          }),
          ringStroke,
        ),
        el(
          'div',
          { class: 'absolute inset-0 flex flex-col items-center justify-center gap-1' },
          el('span', { class: 'font-display text-3xl font-bold text-ink', text: `${report.percentage}%` }),
          el('span', { class: 'text-xs font-medium uppercase tracking-wide text-slate-500', text: 'puntos' }),
        ),
      ),
      el(
        'div',
        { class: 'min-w-0 flex-1 text-center lg:text-left' },
        el('span', {
          class: `result-verdict inline-flex items-center gap-1.5 font-display text-sm font-semibold ${
            report.passed
              ? 'text-emerald-700 dark:text-emerald-300'
              : 'text-rose-700 dark:text-rose-300'
          }`,
          kids: [
            icon(report.passed ? 'check' : 'x', 'h-4 w-4'),
            report.passed ? 'Apto' : 'No apto',
          ],
        }),
        el('h1', {
          class: 'mt-4 font-display text-3xl font-bold text-ink text-balance sm:text-4xl',
          text: report.passed ? '¡Enhorabuena, eres apto!' : '¡Esta vez no ha sido posible!',
        }),
        el('p', { class: 'mt-2 text-sm leading-relaxed text-slate-600' }, [
          'Has sumado ',
          el('strong', {
            class: 'font-semibold text-ink',
            text: `${shownScore} de ${report.totalAnswers} puntos`,
          }),
          ` (${report.percentage}%).`,
          negative ? ` ${wrongPicks} respuestas falladas de ${report.totalAnswers} posibles.` : '',
          report.passed ? ` Por encima del ${PASS_PERCENT}% exigido.` : ` Necesitabas ${report.required} puntos para ser apto (${PASS_PERCENT}%).`,
        ]),
        el(
          'dl',
          {
            class:
              'result-stats mx-auto mt-5 grid max-w-xl grid-cols-2 gap-x-5 gap-y-3.5 border-t border-slate-200/70 pt-4 text-left sm:grid-cols-3 lg:mx-0 dark:border-slate-700/70',
          },
          resultStats.map((stat) =>
            el(
              'div',
              { class: 'min-w-0' },
              el('dt', {
                class: 'text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400',
                text: stat.label,
              }),
              el('dd', {
                class: 'mt-0.5 font-display text-sm font-semibold leading-snug text-ink dark:text-slate-100',
                text: stat.value,
              }),
            ),
          ),
        ),
      ),
      el(
        'div',
        { class: 'flex w-full flex-col gap-2.5 lg:w-auto lg:shrink-0' },
        (report.passed ? [downloadButton, retryFailedButton, retryButton, newButton] : [retryFailedButton, downloadButton, retryButton, newButton]).filter(Boolean),
      ),
    ),
  )

  const legendItem = (tone, label) =>
    el(
      'span',
      { class: 'inline-flex items-center gap-1.5' },
      el('span', { class: `h-2.5 w-2.5 rounded-full ${tone}` }),
      label,
    )

  // A legend is a reading aid, not a container: plain row, no box.
  const legend = el(
    'div',
    {
      class: 'mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-slate-600 dark:text-slate-400',
    },
    [
      legendItem('bg-emerald-500', 'Acertada'),
      legendItem('bg-amber-500', 'Correcta que no marcaste'),
      legendItem('bg-rose-500', 'Fallada'),
      legendItem('bg-slate-400', 'Sin responder'),
    ],
  )

  const review = el(
    'section',
    { class: 'mt-6' },
    el(
      'div',
      { class: 'flex flex-wrap items-center justify-between gap-3' },
      el('h2', { class: 'font-display text-lg font-semibold text-ink', text: 'Revisión del test' }),
      el(
        'div',
        { class: 'flex flex-wrap gap-1 rounded border border-slate-200 bg-white p-1 dark:border-slate-800' },
        [
          buildTab('all', 'Todas', report.total),
          buildTab(STATUS.correct, 'Aciertos', statusCount(STATUS.correct)),
          statusCount(STATUS.partial) ? buildTab(STATUS.partial, 'Parciales', statusCount(STATUS.partial)) : null,
          statusCount(STATUS.wrong) ? buildTab(STATUS.wrong, 'Fallos', statusCount(STATUS.wrong)) : null,
          statusCount(STATUS.unanswered) ? buildTab(STATUS.unanswered, 'Sin responder', statusCount(STATUS.unanswered)) : null,
        ].filter(Boolean),
      ),
    ),
    legend,
    el('div', { class: 'mt-4' }, listHost),
  )

  mountChildren(node, [hero, review, createReadingIsland()])
  renderList()

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      const shown = Math.max(0, Math.min(100, report.percentage))
      ringStroke.setAttribute('stroke-dashoffset', String(CIRCUMFERENCE * (1 - shown / 100)))
    })
  })
}
