import { closeButton } from '../dialog.js'
import { el, icon, append, toast } from '../render.js'
import { setPanelOpen } from '../collapse.js'
import { topics, poolSize, getMeta } from '../data.js'
import { PASS_PERCENT, SUPPORTED_LENGTHS } from '../scoring.js'
import { EXAM, formatClock, remainingSeconds } from '../timer.js'

// Setup screen: mode, topic filter, test length picker and start CTA. The pool
// size drives which lengths are available and the pass requirement.

// Kept across mounts: the hero ships in index.html (see mount()).
let heroNode = null
// The setup island hides once the project section scrolls into view; the
// listener is replaced on every mount because it closes over that mount's
// island and project card.
let islandScrollHandler = null

export const mount = (node, options) => {
  const { onStart, resume = null, onResume, onDiscardResume } = options
  const allTopics = topics()
  const allPool = poolSize(allTopics.map((topic) => topic.id))
  const selected = new Set(allTopics.map((topic) => topic.id))
  let size = 10
  let mode = 'practice'

  const currentPool = () => poolSize(Array.from(selected))

  const chipNodes = []
  const sizeNodes = []
  const modeNodes = []
  let allButton
  let poolLabel
  let poolNote
  let startButton
  let startLabelNode
  let navStartButton
  let navStartLabelNode
  let topicSummary
  let topicToggle
  let topicToggleLabel
  let topicToggleIcon
  let topicsPanel
  let topicsCard
  let sizesCard
  // On phones the 19-topic catalogue pushes the CTA three screens down: the
  // list starts folded there and the sticky summary carries the action.
  const isCompact = window.matchMedia?.('(max-width: 1023px)').matches ?? false
  let topicsExpanded = !isCompact

  const modeCopy = {
    practice: 'Pistas del reglamento en cada pregunta, sin reloj.',
    exam: `${EXAM.size} preguntas de todo el catálogo en ${EXAM.seconds / 60} minutos, sin pistas. No eliges temas ni duración: el examen siempre cubre el catálogo completo.`,
    custom: 'Abre una ventana para elegir preguntas, tiempo, pistas y bloques.',
  }
  const modeDescription = el('p', {
    id: 'mode-description',
    class: 'mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400',
    'aria-live': 'polite',
    text: modeCopy.practice,
  })

  const sync = () => {
    const exam = mode === 'exam'
    const custom = mode === 'custom'
    // An exam draws from the whole catalogue, so the practice selection must not
    // gate it: the picker that would fix a short selection is hidden right now.
    const available = exam || custom ? allPool : currentPool()

    modeNodes.forEach((entry) => {
      const on = entry.key === mode
      if (entry.on === on) return
      entry.on = on
      entry.button.setAttribute('aria-checked', String(on))
      entry.button.tabIndex = on ? 0 : -1
      entry.button.className = modeTabClass(on)
    })
    if (modeDescription.textContent !== modeCopy[mode]) modeDescription.textContent = modeCopy[mode]
    if (topicsCard) topicsCard.classList.toggle('hidden', exam || custom)
    if (sizesCard) sizesCard.classList.toggle('hidden', exam || custom)

    chipNodes.forEach((entry) => {
      const on = selected.has(entry.id)
      if (entry.on === on) return
      entry.on = on
      entry.button.setAttribute('aria-pressed', String(on))
      entry.button.className = chipClass(on)
      entry.check.className = chipCheck(on)
      entry.icon.style.opacity = on ? '1' : '0'
      entry.badge.className = chipBadge(on)
    })

    if (allButton) {
      const allOn = selected.size === allTopics.length
      const allLabel = allOn ? 'Quitar todos' : 'Seleccionar todos'
      if (allButton.textContent !== allLabel) allButton.textContent = allLabel
    }

    if (topicSummary) {
      const summaryText =
        selected.size === allTopics.length
          ? `Todos los temas · ${available} preguntas`
          : `${selected.size} de ${allTopics.length} temas · ${available} preguntas`
      if (topicSummary.textContent !== summaryText) topicSummary.textContent = summaryText
    }

    const fallback = SUPPORTED_LENGTHS.filter((n) => n <= available)
    if (available >= 5 && !fallback.includes(size)) size = fallback[fallback.length - 1]

    sizeNodes.forEach((entry) => {
      const enabled = available >= entry.size && fallback.includes(entry.size)
      const active = entry.size === size && enabled
      if (entry.enabled !== enabled) {
        entry.enabled = enabled
        entry.button.disabled = !enabled
        entry.button.classList.toggle('opacity-40', !enabled)
        entry.button.setAttribute('aria-pressed', String(active))
      }
      if (entry.active !== active) {
        entry.active = active
        entry.button.classList.toggle('size-active', active)
        entry.button.setAttribute('aria-pressed', String(active))
      }
      const hint = !enabled ? 'no hay suficientes preguntas' : ''
      if (entry.hint.textContent !== hint) entry.hint.textContent = hint
      // The 5-question option still runs on a smaller pool.
      if (available < entry.size && entry.size === 5 && available >= 1) {
        entry.hint.textContent = `solo ${available} disponibles`
      }
    })

    const label = `${available} ${available === 1 ? 'pregunta disponible' : 'preguntas disponibles'}`
    if (poolLabel.textContent !== label) poolLabel.textContent = label

    const shortPool = !custom && available < 5
    const note = custom
      ? 'Test a medida: elige número, tiempo y bloques en la ventana de configuración.'
      : shortPool
        ? 'Necesitas al menos 5 preguntas: selecciona más temas.'
        : exam
          ? `Examen: ${Math.min(EXAM.size, available)} preguntas · ${EXAM.seconds / 60} minutos · sin pistas`
          : `Apto con ≥${PASS_PERCENT}% de los puntos · ${size} preguntas`
    const noteClass = shortPool ? 'text-xs font-medium text-rose-700' : 'text-xs text-slate-500'
    if (poolNote.textContent !== note) poolNote.textContent = note
    if (poolNote.className !== noteClass) poolNote.className = noteClass
    if (startButton.disabled !== shortPool) startButton.disabled = shortPool
    const startText = custom ? 'Configurar test a medida' : exam ? 'Empezar examen' : 'Comenzar test'
    if (startLabelNode.textContent !== startText) startLabelNode.textContent = startText
    if (navStartLabelNode.textContent !== startText) navStartLabelNode.textContent = startText
    if (navStartButton.disabled !== shortPool) navStartButton.disabled = shortPool
  }

  // A compact segmented control: the three modalities are comparable at a
  // glance and one description explains the active one, instead of three tall
  // cards repeating their copy.
  const modeTabClass = (on) =>
    `inline-flex items-center justify-center gap-2 rounded px-1.5 py-2.5 text-sm font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-600 sm:px-2.5 ${
      on
        ? 'bg-brand-600 text-white shadow-card'
        : 'text-slate-600 hover:bg-white hover:text-brand-700 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white'
    }`

  // The third option is an action, not a stored mode: it opens the custom test
  // dialog and, if the dialog closes without starting, the previous modality
  // comes back. That keeps the setup screen honest after a cancel.
  let openingCustom = false

  const applyMode = (key) => {
    if (mode === key) return
    mode = key
    sync()
  }

  const openCustom = () => {
    if (openingCustom) return
    const previous = mode === 'custom' ? 'practice' : mode
    applyMode('custom')
    openingCustom = true
    import('../custom-test.js')
      .then(({ open }) => {
        // The user may have switched modality (or started a test) while the
        // modal chunk loaded; never open a dialog over another screen.
        if (mode !== 'custom') {
          openingCustom = false
          return
        }
        open({
          onStart: (config) => onStart(config),
          onClose: () => {
            openingCustom = false
            if (mode === 'custom') {
              applyMode(previous)
              modeNodes.find((entry) => entry.key === previous)?.button.focus({ preventScroll: true })
            }
          },
        })
      })
      .catch(() => {
        openingCustom = false
        if (mode !== 'custom') return
        applyMode(previous)
        toast('No se pudo abrir el test a medida. Vuelve a intentarlo.')
      })
  }

  const selectMode = (key) => {
    if (key === 'custom') {
      openCustom()
      return
    }
    applyMode(key)
  }

  // Arrow keys move the choice like a real radio group; Enter and Space already
  // click a button natively.
  const onModeKey = (event, key) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    const order = modeNodes.map((entry) => entry.key)
    const next = order[(order.indexOf(key) + step + order.length) % order.length]
    selectMode(next)
    modeNodes.find((entry) => entry.key === next).button.focus()
  }

  const buildModeTab = (key, title, iconName) => {
    const button = el(
      'button',
      {
        type: 'button',
        role: 'radio',
        'aria-checked': 'false',
        tabindex: '-1',
        'data-mode': key,
        class: modeTabClass(false),
        on: {
          click: () => selectMode(key),
          keydown: (event) => onModeKey(event, key),
        },
      },
      // The icons are hidden on the narrowest phones so the three labels fit;
      // they return from `sm` up.
      icon(iconName, 'hidden h-4 w-4 shrink-0 sm:block'),
      el('span', { class: 'truncate', text: title }),
    )
    modeNodes.push({ key, button })
    return button
  }

  // A reload mid-attempt leaves a saved session: resuming keeps its questions,
  // answers and remaining time. Exams and custom timed tests share the slot, so
  // the banner names the right one.
  const resumeMode = resume?.config?.mode
  const resumeIsCustom = resumeMode === 'custom'
  const resumeIsPractice = resumeMode === 'practice'
  const resumeKind = resumeIsPractice ? 'test de práctica' : resumeIsCustom ? 'test' : 'examen'
  const resumeLeft = resume
    ? resumeIsPractice
      ? null
      : resumeIsCustom
        ? resume.remaining
        : remainingSeconds(resume.deadline, Date.now())
    : 0
  const resumeExpiry = resume && (resumeIsCustom || resumeIsPractice)
    ? new Date(resume.expiresAt).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    : null
  const resumeNote = resumeIsPractice
    ? `Conservamos tus respuestas y la pregunta en la que estabas. El intento caduca el ${resumeExpiry}.`
    : resumeIsCustom
      ? `Quedan ${formatClock(resumeLeft)}. El reloj queda en pausa hasta que lo reanudes; el intento caduca el ${resumeExpiry}.`
      : `Quedan ${formatClock(resumeLeft)}. El reloj no se detiene: si el tiempo se agota antes de que vuelvas, el examen se pierde.`
  const resumeBanner = resume
    ? el(
      'section',
      { class: 'setup-notice' },
      el(
        'div',
        { class: 'flex flex-wrap items-start justify-between gap-4' },
        el(
          'div',
          { class: 'flex items-start gap-3' },
          el('span', {
            class:
              'grid h-10 w-10 shrink-0 place-items-center rounded-md bg-white text-amber-700 shadow-sm dark:bg-amber-900/50 dark:text-amber-200',
            kids: [icon('clock', 'h-5 w-5')],
          }),
          el(
            'div',
            { class: 'min-w-0' },
            el('h2', { class: 'font-display text-lg font-semibold text-ink', text: `Tienes un ${resumeKind} a medias` }),
            el('p', {
              class: 'mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300',
              text: resumeNote,
            }),
          ),
        ),
        el(
          'div',
          { class: 'flex w-full flex-wrap gap-2 sm:w-auto' },
          el('button', {
            type: 'button',
            'data-action': 'resume-session',
            class:
              'inline-flex flex-1 items-center justify-center gap-2 rounded bg-amber-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-amber-500 active:translate-y-px sm:flex-none',
            on: { click: onResume },
            kids: [icon('right', 'h-4 w-4'), 'Reanudar'],
          }),
          el('button', {
            type: 'button',
            'data-action': 'discard-session',
            class:
              'inline-flex flex-1 items-center justify-center rounded border border-amber-300 bg-white px-4 py-2 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200 dark:hover:bg-amber-900/40 sm:flex-none',
            on: { click: onDiscardResume },
            text: 'Descartar',
          }),
        ),
      ),
    )
    : null

  // The three setup steps share one header grid: the numeral and the heading
  // start on the same top line, and the subtitle sits close under the heading.
  // The numeral sits on the heading's own size: the order is the information,
  // and at display size it out-shouted the step it was numbering.
  const sectionHeader = (number, title, subtitle, headingId) =>
    el(
      'div',
      { class: 'grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-3' },
      el('span', {
        class:
          'col-start-1 row-span-2 self-start font-display text-lg font-bold leading-tight tabular-nums text-brand-600 dark:text-brand-400',
        text: number,
      }),
      el('h2', {
        id: headingId,
        class: 'col-start-2 row-start-1 font-display text-lg font-semibold leading-tight text-ink',
        text: title,
      }),
      el('div', { class: 'col-start-2 row-start-2' }, subtitle),
    )

  const modeCard = el(
    'section',
    { class: 'setup-card mt-6 rounded-md border border-slate-200/80 bg-white p-5 shadow-card sm:p-6' },
    sectionHeader(
      '1',
      'Modalidad',
      el('p', { class: 'text-xs text-slate-500', text: 'Con o sin reloj, y con o sin pistas.' }),
      'mode-title',
    ),
    el('div', {
      role: 'radiogroup',
      'aria-labelledby': 'mode-title',
      'aria-describedby': 'mode-description',
      class:
        'mt-4 grid grid-cols-3 gap-1 rounded-md border border-slate-200 bg-slate-50/70 p-1 dark:border-slate-700 dark:bg-slate-800/40',
      kids: [
        buildModeTab('practice', 'Práctica', 'bulb'),
        buildModeTab('exam', 'Examen', 'clock'),
        buildModeTab('custom', 'A medida', 'grid'),
      ],
    }),
    modeDescription,
  )

  const chipClass = (on) =>
    `option flex w-full items-center gap-3 rounded border px-3.5 py-3 text-left ${on ? 'border-brand-300 bg-brand-50/60 dark:border-brand-500 dark:bg-brand-900/30' : 'border-slate-200 bg-white hover:border-brand-300 hover:shadow-card dark:border-slate-700 dark:bg-slate-800/60'}`

  // Rule codes read as codes, not as counters, so they ship in the data face.
  const chipBadge = (on) =>
    `grid h-8 min-w-8 shrink-0 place-items-center rounded border px-1.5 font-display text-xs font-semibold tabular-nums transition ${on ? 'border-brand-200 bg-brand-50 text-brand-700 dark:border-brand-700 dark:bg-brand-900/60 dark:text-brand-200' : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'}`

  const chipCheck = (on) =>
    `grid h-5 w-5 shrink-0 place-items-center rounded border-2 transition ${on ? 'border-brand-600 bg-brand-600' : 'border-slate-300 bg-transparent dark:border-slate-600'}`

  const buildChip = (topic) => {
    const checkIcon = icon('check', 'h-3.5 w-3.5 text-white')
    checkIcon.style.opacity = '0'
    const check = el('span', { class: chipCheck(false), kids: [checkIcon] })
    const badge = el('span', { class: chipBadge(false), text: topic.id })
    const count = poolSize([topic.id])
    const button = el(
      'button',
      {
        type: 'button',
        'aria-pressed': 'false',
        'data-topic': topic.id,
        class: chipClass(false),
        on: {
          click: () => {
            if (selected.has(topic.id)) selected.delete(topic.id)
            else selected.add(topic.id)
            sync()
          },
        },
      },
      badge,
      el(
        'span',
        { class: 'min-w-0 flex-1' },
        el('span', { class: 'block text-sm font-semibold leading-snug text-ink', text: topic.label }),
        el('span', { class: 'block text-xs text-slate-600', text: `${count} ${count === 1 ? 'pregunta' : 'preguntas'}` }),
      ),
      check,
    )
    chipNodes.push({ id: topic.id, button, check, icon: checkIcon, badge })
    return button
  }

  // Deliberately secondary to the question count: the minutes are an approximation.
  const estimateMinutes = (n) => {
    if (n <= 5) return 10
    if (n <= 10) return 15
    if (n <= 20) return 25
    return 35
  }

  const buildSizeButton = (n) => {
    const hint = el('span', { class: 'block text-xs text-slate-500' })
    const button = el(
      'button',
      {
        type: 'button',
        'data-size': String(n),
        'aria-pressed': 'false',
        class: 'option group relative rounded border border-slate-200 bg-white px-4 py-4 text-center transition',
        on: {
          click: () => {
            if (button.disabled) return
            size = n
            sync()
          },
        },
      },
      el('span', { class: 'block font-display text-2xl font-bold text-ink', text: String(n) }),
      el('span', { class: 'mt-0.5 block text-xs font-normal text-slate-500', text: 'preguntas' }),
      el('span', {
        class: 'mt-1 block text-xs font-medium text-slate-500',
        text: `${estimateMinutes(n)} minutos aprox.`,
      }),
      hint,
    )
    sizeNodes.push({ size: n, button, hint })
    return button
  }

  // The hero is static markup in index.html: it is the first paint and holds
  // the LCP screenshot, so it must not wait for this script. Only its
  // dataset-derived figure is synced here.
  if (!heroNode) {
    heroNode = document.getElementById('setup-hero')
    // The dark-scheme gradient is a stylesheet override of the utility gradient,
    // so the node needs the class the override is written against.
    heroNode?.classList.add('setup-hero')
    const questionCount = String(getMeta().questionCount)
    const topicCount = String(allTopics.length)
    heroNode?.querySelectorAll('[data-question-count]').forEach((node) => {
      if (node.textContent !== questionCount) node.textContent = questionCount
    })
    heroNode?.querySelectorAll('[data-topic-count]').forEach((node) => {
      if (node.textContent !== topicCount) node.textContent = topicCount
    })
  }
  if (!heroNode) {
    heroNode = el('h1', {
      class: 'rounded-md bg-gradient-to-br from-brand-950 via-brand-900 to-brand-700 p-6 font-display text-3xl font-bold text-white shadow-lift sm:p-8',
      text: 'Prepara tu test de reglas de juego',
    })
  }
  const hero = heroNode

  topicsCard = el(
    'section',
    { class: 'setup-card mt-6 rounded-md border border-slate-200/80 bg-white p-5 shadow-card sm:p-6' },
    el(
      'div',
      { class: 'flex flex-wrap items-center justify-between gap-3' },
      sectionHeader(
        '2',
        'Temas del test',
        (topicSummary = el('p', { class: 'text-xs text-slate-500' })),
      ),
      el(
        'div',
        { class: 'flex w-full flex-wrap items-center gap-2 sm:w-auto' },
        (allButton = el('button', {
          type: 'button',
          'data-action': 'toggle-all',
          class: 'inline-flex min-h-11 flex-1 items-center justify-center rounded border border-slate-200 px-4 text-xs font-semibold text-slate-600 transition hover:border-brand-400 hover:bg-brand-50 hover:text-brand-700 active:translate-y-px dark:border-slate-700 dark:text-slate-300 dark:hover:border-brand-500 dark:hover:bg-brand-900/40 dark:hover:text-brand-200 sm:flex-none',
          on: {
            click: () => {
              if (selected.size === allTopics.length) selected.clear()
              else allTopics.forEach((topic) => selected.add(topic.id))
              sync()
            },
          },
          text: 'Quitar todos',
        })),
        (topicToggle = el(
          'button',
          {
            type: 'button',
            'data-action': 'toggle-topics',
            'aria-expanded': 'false',
            'aria-controls': 'topic-grid',
            class: 'inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded border border-brand-200 bg-brand-50 px-4 text-xs font-semibold text-brand-700 transition hover:border-brand-300 hover:bg-brand-100 active:translate-y-px dark:border-brand-700 dark:bg-brand-900/30 dark:text-brand-200 dark:hover:border-brand-500 dark:hover:bg-brand-900/50 sm:flex-none',
            on: {
              click: () => {
                topicsExpanded = !topicsExpanded
                syncTopics()
              },
            },
          },
          (topicToggleLabel = el('span', { text: 'Ver temas' })),
          (topicToggleIcon = icon('caret-down', 'h-4 w-4 transition-transform duration-300')),
        )),
      ),
    ),
    (topicsPanel = el(
      'div',
      { class: 'setup-topics-panel' },
      el(
        'div',
        { class: 'setup-topics-panel__inner' },
        el('div', {
          id: 'topic-grid',
          class: 'mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3',
          kids: allTopics.map(buildChip),
        }),
      ),
    )),
  )

  const syncTopics = () => {
    setPanelOpen(topicsPanel, topicsExpanded)
    if (topicsExpanded) topicsPanel.removeAttribute('inert')
    else topicsPanel.setAttribute('inert', '')
    topicToggle.setAttribute('aria-expanded', String(topicsExpanded))
    topicToggleLabel.textContent = topicsExpanded ? 'Ocultar temas' : 'Ver temas'
    topicToggleIcon.classList.toggle('rotate-180', topicsExpanded)
  }

  sizesCard = el(
    'section',
    { class: 'setup-card mt-6 rounded-md border border-slate-200/80 bg-white p-5 shadow-card sm:p-6' },
    sectionHeader(
      '3',
      'Preguntas por cuestionario',
      el(
        'p',
        { class: 'text-xs text-slate-500', text: `Se aprueba con un ${PASS_PERCENT}% o más. ` },
        el('strong', { class: 'font-semibold text-ink', text: 'Una o varias respuestas correctas por pregunta.' }),
      ),
    ),
    el('div', {
      class: 'mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4',
      kids: SUPPORTED_LENGTHS.map(buildSizeButton),
    }),
  )

  poolLabel = el('p', { class: 'text-sm font-semibold text-ink' })
  poolNote = el('p', { class: 'text-xs text-slate-500' })

  startLabelNode = el('span', { text: 'Comenzar test' })
  startButton = el('button', {
    type: 'button',
    'data-action': 'start',
    class:
      'group inline-flex w-full items-center justify-center gap-2 rounded bg-gradient-to-r from-brand-600 to-brand-500 px-7 py-3.5 font-semibold text-white shadow-lift transition hover:-translate-y-0.5 hover:from-brand-500 hover:to-brand-400 active:translate-y-0 active:brightness-95 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 sm:w-auto',
    on: {
      click: () => {
        if (startButton.disabled) return
        // The third option owns its own confirmation dialog: the main button
        // reopens it instead of starting a test with the practice selection.
        if (mode === 'custom') {
          openCustom()
          return
        }
        // An exam always draws from the whole catalogue; main.js shows the
        // briefing before every exam, including the repeat-test path.
        if (mode === 'exam') {
          onStart({ topics: allTopics.map((topic) => topic.id), size: EXAM.size, mode: 'exam' })
          return
        }
        onStart({ topics: Array.from(selected), size, mode: 'practice' })
      },
    },
    kids: [startLabelNode, icon('right', 'h-5 w-5 transition-transform group-hover:translate-x-0.5')],
  })

  // The original summary is preserved in the page flow: pool count, pass
  // requirement and the labelled start CTA. The floating island below is the
  // phone-wide shortcut nav and shares the same action.
  const summary = el(
    'div',
    { class: 'setup-summary mx-4 mt-6 mb-5 flex flex-col gap-4 rounded-md border border-slate-200/80 bg-white/95 p-5 shadow-lift backdrop-blur sm:mx-6 sm:flex-row sm:items-center sm:justify-between sm:bg-white dark:border-slate-700 dark:bg-slate-900/95 sm:dark:bg-slate-900 lg:mx-0 lg:mb-0' },
    el('div', null, poolLabel, poolNote),
    startButton,
  )

  navStartLabelNode = el('span', { class: 'sr-only', text: 'Comenzar test' })
  navStartButton = el('button', {
    type: 'button',
    'data-action': 'nav-start',
    class: 'setup-island__start',
    on: { click: () => startButton.click() },
    kids: [icon('play', 'h-5 w-5'), navStartLabelNode],
  })

  const contentDetails = el(
    'details',
    {
      class: 'setup-island__details',
      'data-content-menu': true,
      on: {
        toggle: (event) => {
          document.body.classList.toggle('setup-modal-open', event.currentTarget.open)
        },
      },
    },
    el(
      'summary',
      { class: 'setup-island__action list-none [&::-webkit-details-marker]:hidden', 'aria-label': 'Contenido' },
      icon('doc', 'h-5 w-5'),
    ),
    el('div', {
      class: 'setup-island__scrim',
      on: {
        click: () => {
          contentDetails.open = false
        },
      },
    }),
    el(
      'nav',
      { 'aria-label': 'Contenido', class: 'setup-island__menu' },
      el(
        'div',
        { class: 'setup-island__menu-head' },
        el('p', { class: 'font-display text-xl font-bold text-ink', text: 'Contenido' }),
        closeButton(() => {
          contentDetails.open = false
        }),
      ),
      el('a', { href: '/', class: 'setup-island__menu-link', text: 'Inicio' }),
      el('hr', { class: 'setup-island__menu-rule' }),
      el('a', { href: '/reglas/', class: 'setup-island__menu-link', text: 'Reglas de Juego' }),
      el('a', { href: '/aclaraciones/', class: 'setup-island__menu-link', text: 'Aclaraciones' }),
      el('a', { href: '/temas/', class: 'setup-island__menu-link', text: 'Temas y preguntas' }),
    ),
  )

  const island = el(
    'div',
    { class: 'setup-island' },
    contentDetails,
    navStartButton,
    el(
      'a',
      { href: '/#sin-conexion', 'aria-label': 'Modo sin conexión', class: 'setup-island__action' },
      icon('cloud-off', 'h-5 w-5'),
    ),
  )

  // Supplementary context, deliberately not another floating card: the page
  // already has two tool panels, so this closes with a rule instead.
  const gitHubCard = el(
    'section',
    { class: 'setup-project relative overflow-hidden bg-gradient-to-br from-brand-950 via-brand-900 to-brand-700 text-white' },
    el('div', { class: 'hero-glow pointer-events-none absolute inset-0', 'aria-hidden': 'true' }),
    el(
      'div',
      { class: 'pointer-events-none absolute -right-16 top-1/2 hidden -translate-y-1/2 text-white opacity-[0.12] sm:block' },
      el(
        'svg',
        { viewBox: '0 0 400 200', width: '620', height: '310', fill: 'none', stroke: 'currentColor', 'stroke-width': '3', 'aria-hidden': 'true', focusable: 'false' },
        el('rect', { x: '1.5', y: '1.5', width: '397', height: '197' }),
        el('line', { x1: '200', y1: '1.5', x2: '200', y2: '198.5' }),
        el('path', { d: 'M1.5 25 A60 60 0 0 1 60 85 L60 115 A60 60 0 0 1 1.5 175' }),
        el('path', { d: 'M398.5 25 A60 60 0 0 0 340 85 L340 115 A60 60 0 0 0 398.5 175' }),
        el('line', { x1: '1.5', y1: '85', x2: '1.5', y2: '115', 'stroke-width': '9' }),
        el('line', { x1: '398.5', y1: '85', x2: '398.5', y2: '115', 'stroke-width': '9' }),
      ),
    ),
    el(
      'div',
      { class: 'relative px-4 py-8 sm:px-6 sm:py-10 lg:px-6 lg:py-12' },
      el(
        'div',
        { class: 'lg:grid lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-center lg:gap-12' },
        el(
          'div',
          null,
          el(
            'div',
            { class: 'flex items-center gap-3' },
            icon('github', 'h-6 w-6 shrink-0 text-white/80'),
            el('h2', { class: 'font-display text-xl font-bold text-white', text: 'Sobre este proyecto' }),
          ),
          el('p', {
            class: 'mt-3 max-w-lg text-sm leading-relaxed text-brand-100/90',
            text: 'Herramienta de estudio independiente, sin vinculación con la IHF, la RFEBM ni ninguna otra institución. Los datos expuestos son de dominio público.',
          }),
        ),
        el(
          'div',
          { class: 'mt-6 flex flex-col items-start gap-3 text-sm font-semibold lg:mt-0' },
          el('a', {
            href: 'https://github.com/santimb96/ihf-rule-test',
            target: '_blank',
            rel: 'noopener',
            class: 'inline-flex min-h-6 items-center gap-1.5 text-white underline-offset-4 transition hover:text-accent-300 hover:underline',
            kids: [icon('github', 'h-4 w-4'), 'Ver el proyecto en GitHub'],
          }),
          el('a', {
            href: 'https://github.com/santimb96/ihf-rule-test/issues',
            target: '_blank',
            rel: 'noopener',
            class: 'inline-flex min-h-6 items-center gap-1.5 text-brand-100 underline-offset-4 transition hover:text-white hover:underline',
            kids: [icon('issue', 'h-4 w-4 shrink-0'), 'Abrir una issue'],
          }),
          el('a', {
            href: 'https://ko-fi.com/smartinezdev',
            target: '_blank',
            rel: 'noopener',
            'aria-label': 'Invítame a un café en Ko-fi',
            class: 'donate-btn donate-btn--lg coffee-link',
            kids: [icon('coffee', 'donate-btn__icon'), 'Invítame a un café'],
          }),
        ),
      ),
    ),
  )

  // The hero stays attached: detaching it (even to append it back in the same
  // batch) makes Chrome drop its paint as an LCP candidate, which would defeat
  // having it in the initial HTML. Only the cards are rebuilt.
  //
  // Below the desktop breakpoint the cards share one sheet: the wave at the
  // bottom of the hero hands off to a single surface instead of a stack of
  // floating cards. Desktop dissolves the sheet again (see styles.css).
  const sheet = el('div', { class: 'setup-sheet' })
  append(sheet, [resumeBanner, modeCard, topicsCard, sizesCard, summary, gitHubCard, island])
  if (hero.parentNode !== node) node.insertBefore(hero, node.firstChild)
  Array.from(node.childNodes).forEach((child) => {
    if (child !== hero) node.removeChild(child)
  })
  append(node, [sheet])
  sync()
  syncTopics()

  // The island is fixed so it follows the whole setup page. It steps aside
  // when "Sobre este proyecto" reaches the bottom of the viewport and comes
  // back on the way up, instead of covering the project/footer copy.
  const syncIsland = () => {
    if (typeof gitHubCard.getBoundingClientRect !== 'function') return
    const islandHeight = island.offsetHeight || 64
    const hide = gitHubCard.getBoundingClientRect().top <= window.innerHeight - islandHeight - 8
    island.classList.toggle('is-hidden', hide)
    if (hide) island.setAttribute('inert', '')
    else island.removeAttribute('inert')
  }
  if (islandScrollHandler) window.removeEventListener('scroll', islandScrollHandler)
  let islandTick = false
  islandScrollHandler = () => {
    if (islandTick) return
    islandTick = true
    const run = () => {
      islandTick = false
      syncIsland()
    }
    if (typeof window.requestAnimationFrame === 'function') window.requestAnimationFrame(run)
    else run()
  }
  window.addEventListener('scroll', islandScrollHandler, { passive: true })
  syncIsland()
}
