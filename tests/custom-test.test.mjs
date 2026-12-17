import test from 'node:test'
import assert from 'node:assert/strict'
import { installFakeDom, seedToast } from './helpers/fake-dom.mjs'

// The custom test modal: search matching, block/question selection, the start
// config, the timer behaviour and the saved-session round-trip.

const { document } = installFakeDom()
const toast = seedToast(document)

const { load, questions, topics, pool } = await import('../scripts/data.js')
await load()
const { open, normalizeQuery, matchesQuestion, matchesText, searchText, PREFS_KEY } = await import('../scripts/custom-test.js')
const { mount: mountQuiz } = await import('../scripts/screens/quiz.js')
const { mount: mountResults } = await import('../scripts/screens/results.js')
const { mount: mountSetup } = await import('../scripts/screens/setup.js')
const { createQuiz } = await import('../scripts/quiz.js')
const ExamSession = await import('../scripts/exam-session.js')
const Stats = await import('../scripts/stats.js')

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const waitFor = async (root, selector, tries = 80) => {
  for (let i = 0; i < tries; i++) {
    const node = root.querySelector(selector)
    if (node) return node
    await wait(10)
  }
  return null
}

const modal = () => document.getElementById('custom-test')
const closeModal = () => {
  const node = modal()
  if (!node) return
  const close = node.querySelector('.dialog-close')
  close?.click()
}

const openModal = async (options = {}) => {
  const starts = []
  let closed = 0
  const handle = open({
    onStart: (config) => starts.push(config),
    onClose: () => {
      closed += 1
      options.onClose?.()
    },
  })
  const node = await waitFor(document.body, '[data-question-id]')
  assert.ok(node, 'modal built')
  return { handle, starts, closed: () => closed, dialog: modal() }
}

// --- search ----------------------------------------------------------------
test('search normalizes accents and case', () => {
  assert.equal(normalizeQuery('  PORTERO '), 'portero')
  assert.equal(normalizeQuery('área'), 'area')
  assert.equal(normalizeQuery('SanciÓn'), 'sancion')
})

test('search matches statement, id, options and block label, requiring every word', () => {
  const question = questions().find((entry) => entry.id === '1.1') || questions()[0]
  assert.equal(matchesQuestion(question, question.id), true)
  assert.equal(matchesQuestion(question, 'zzzz-no-existe'), false)
  assert.equal(matchesQuestion(question, `${question.id} zzzz`), false)
  assert.equal(matchesQuestion(question, 'zona de cambios', 'Zona de cambios'), true)
  assert.equal(matchesQuestion(question, '', 'Zona de cambios'), true)
  assert.equal(matchesQuestion(question, question.rules.split(',')[0].trim()), true)

  const haystack = searchText(question, 'Zona de cambios')
  assert.ok(haystack.includes('zona de cambios'))
  assert.equal(matchesText(haystack, ['zona', 'cambios']), true)
  assert.equal(matchesText(haystack, 'zona zzzz'), false)
})

// --- modal -----------------------------------------------------------------
test('the modal lists every block with its questions and a live summary', async () => {
  const { starts, dialog } = await openModal()
  assert.equal(dialog.querySelectorAll('[data-block-toggle]').length, topics().length)
  assert.equal(dialog.querySelector('[data-mode]'), null)
  assert.match(dialog.textContent, new RegExp(`${questions().length} preguntas seleccionadas`))
  assert.match(dialog.textContent, /el test tendrá 10 preguntas/)
  const start = dialog.querySelector('[data-action="start-custom"]')
  assert.equal(start.disabled, false)

  const size20 = dialog.querySelector('[data-size="20"]')
  size20.click()
  assert.match(dialog.textContent, /el test tendrá 20 preguntas/)

  start.click()
  assert.equal(starts.length, 1)
  assert.equal(starts[0].mode, 'custom')
  assert.equal(starts[0].size, 20)
  assert.equal(starts[0].seconds, 15 * 60)
  assert.equal(starts[0].hints, true)
  assert.equal(starts[0].questionIds.length, questions().length)
  assert.equal(starts[0].topics.length, topics().length)
  assert.equal(modal(), null, 'the dialog closes when the test starts')
  assert.ok(JSON.parse(localStorage.getItem(PREFS_KEY)))
})

test('a block control selects or clears the whole block', async () => {
  const { dialog } = await openModal()
  const blockQuestions = questions().filter((question) => question.topic === '1').length
  const summary = () => dialog.querySelector('[data-summary]').textContent

  dialog.querySelector('[data-block-select="1"]').click()
  assert.match(summary(), new RegExp(`${questions().length - blockQuestions} preguntas seleccionadas`))
  assert.equal(dialog.querySelector('[data-block-select="1"]').getAttribute('aria-checked'), 'false')
  assert.equal(dialog.querySelector('[data-block-select="1"]').textContent, 'Todo')

  dialog.querySelector('[data-block-select="1"]').click()
  assert.match(summary(), new RegExp(`${questions().length} preguntas seleccionadas`))
  assert.equal(dialog.querySelector('[data-block-select="1"]').getAttribute('aria-checked'), 'true')
  assert.equal(dialog.querySelector('[data-block-select="1"]').textContent, 'Quitar')
  closeModal()
})

test('individual questions toggle and the start is disabled with an empty bank', async () => {
  const { starts, dialog } = await openModal()
  const row = dialog.querySelector('[data-question-id]')
  row.click()
  assert.equal(row.getAttribute('aria-checked'), 'false')
  row.click()
  assert.equal(row.getAttribute('aria-checked'), 'true')

  dialog.querySelector('[data-action="toggle-all-custom"]').click()
  assert.match(dialog.textContent, /0 preguntas seleccionadas/)
  const start = dialog.querySelector('[data-action="start-custom"]')
  assert.equal(start.disabled, true)
  start.click()
  assert.equal(starts.length, 0)
  closeModal()
})

test('a block expands and collapses on its header', async () => {
  const { dialog } = await openModal()
  const header = dialog.querySelector('[data-block-toggle="1"]')
  const panel = document.getElementById(header.getAttribute('aria-controls'))
  assert.equal(header.getAttribute('aria-expanded'), 'false')
  assert.equal(panel.classList.contains('hidden'), true)

  header.click()
  assert.equal(header.getAttribute('aria-expanded'), 'true')
  assert.equal(panel.classList.contains('hidden'), false)
  closeModal()
})

test('the search filters visible questions and selects or clears its results', async () => {
  const { dialog } = await openModal()
  const input = dialog.querySelector('[data-action="search"]')
  input.value = 'portero'
  input.dispatch('input')

  const visible = dialog.querySelectorAll('[data-question-id]:not(.hidden)')
  assert.ok(visible.length > 0, 'some questions match')
  assert.ok(visible.length < questions().length, 'not the whole catalogue matches')
  assert.match(dialog.textContent, /preguntas coinciden con la búsqueda/)

  const before = Number(dialog.querySelector('[data-summary]').textContent.match(/^(\d+)/)[1])
  dialog.querySelector('[data-action="clear-results"]').click()
  const after = Number(dialog.querySelector('[data-summary]').textContent.match(/^(\d+)/)[1])
  assert.equal(before - after, visible.length)

  dialog.querySelector('[data-action="select-results"]').click()
  const restored = Number(dialog.querySelector('[data-summary]').textContent.match(/^(\d+)/)[1])
  assert.equal(restored, before)

  input.value = ''
  input.dispatch('input')
  dialog.querySelectorAll('[data-block-toggle]').forEach((header) => {
    assert.equal(header.getAttribute('aria-expanded'), 'false')
  })
  closeModal()
})

test('the search clear button erases the query and restores the list', async () => {
  const { dialog } = await openModal()
  const input = dialog.querySelector('[data-action="search"]')
  const clear = dialog.querySelector('[data-action="clear-search"]')
  assert.ok(clear, 'the search ships a clear control')
  assert.equal(clear.hidden, true)

  input.value = 'portero'
  input.dispatch('input')
  assert.equal(clear.hidden, false)
  assert.ok(dialog.querySelectorAll('[data-question-id]:not(.hidden)').length > 0)

  clear.click()
  assert.equal(input.value, '')
  assert.equal(clear.hidden, true)
  assert.equal(dialog.querySelectorAll('[data-question-id].hidden').length, 0)
  closeModal()
})

test('searching reveals the result actions only while there is a query', async () => {
  const { dialog } = await openModal()
  const input = dialog.querySelector('[data-action="search"]')
  const actions = dialog.querySelector('[data-action="select-results"]').parentNode
  const global = dialog.querySelector('[data-action="toggle-all-custom"]')

  assert.equal(actions.classList.contains('hidden'), true)
  assert.equal(global.classList.contains('hidden'), false)
  input.value = 'portero'
  input.dispatch('input')
  assert.equal(actions.classList.contains('hidden'), false)
  assert.equal(actions.classList.contains('flex'), true)
  assert.equal(global.classList.contains('hidden'), true, 'the all-bank action hides while filtering')

  input.value = ''
  input.dispatch('input')
  assert.equal(actions.classList.contains('hidden'), true)
  assert.equal(actions.classList.contains('flex'), false)
  assert.equal(global.classList.contains('hidden'), false)
  closeModal()
})

test('toggling a block during a search keeps non-matching rows hidden', async () => {
  const { dialog } = await openModal()
  const input = dialog.querySelector('[data-action="search"]')
  input.value = 'portero'
  input.dispatch('input')

  const topic = '8'
  const blockRows = questions().filter((question) => question.topic === topic)
  const hiddenBefore = dialog
    .querySelectorAll('[data-question-id].hidden')
    .map((row) => row.getAttribute('data-question-id'))
  assert.ok(blockRows.some((question) => hiddenBefore.includes(question.id)), 'the block has filtered rows')

  dialog.querySelector(`[data-block-select="${topic}"]`).click()

  const hiddenAfter = dialog
    .querySelectorAll('[data-question-id].hidden')
    .map((row) => row.getAttribute('data-question-id'))
  assert.deepEqual(hiddenAfter, hiddenBefore, 'selection must not unhide filtered rows')
  closeModal()
})

test('the chosen size, time and hints survive a cancel and come back on the next open', async () => {
  localStorage.removeItem(PREFS_KEY)
  const first = await openModal()
  first.dialog.querySelector('[data-size="20"]').click()
  first.dialog.querySelector('[data-minutes="25"]').click()
  first.dialog.querySelector('[data-hints="false"]').click()
  closeModal()

  const second = await openModal()
  assert.equal(second.dialog.querySelector('[data-size="20"]').getAttribute('aria-pressed'), 'true')
  assert.equal(second.dialog.querySelector('[data-minutes="25"]').getAttribute('aria-pressed'), 'true')
  assert.equal(second.dialog.querySelector('[data-hints="false"]').getAttribute('aria-pressed'), 'true')
  closeModal()
  localStorage.removeItem(PREFS_KEY)
})

test('the hints toggle reaches the start config', async () => {
  const { starts, dialog } = await openModal()
  assert.equal(dialog.querySelector('[data-hints="true"]').getAttribute('aria-pressed'), 'true')
  dialog.querySelector('[data-hints="false"]').click()
  assert.match(dialog.querySelector('[data-summary]').textContent, /sin pistas/)
  dialog.querySelector('[data-action="start-custom"]').click()
  assert.equal(starts[0].hints, false)
})

test('the setup opens the modal from the third option and restores the previous mode on cancel', async () => {
  const screen = document.createElement('div')
  const starts = []
  mountSetup(screen, { onStart: (config) => starts.push(config) })

  const custom = screen.querySelector('[data-mode="custom"]')
  assert.ok(custom, 'third option exists')
  custom.click()

  const dialog = await waitFor(document.body, '[data-question-id]')
  assert.ok(dialog, 'modal opened from the mode selector')
  assert.equal(custom.getAttribute('aria-checked'), 'true')

  const close = modal().querySelector('.dialog-close')
  close.click()
  assert.equal(modal(), null)
  assert.equal(screen.querySelector('[data-mode="practice"]').getAttribute('aria-checked'), 'true')
  assert.equal(starts.length, 0)
})

test('starting from the setup hands the custom config to onStart', async () => {
  localStorage.removeItem(PREFS_KEY)
  const screen = document.createElement('div')
  const starts = []
  mountSetup(screen, { onStart: (config) => starts.push(config) })

  screen.querySelector('[data-mode="custom"]').click()
  const dialog = await waitFor(document.body, '[data-question-id]')
  assert.ok(dialog)
  modal().querySelector('[data-size="5"]').click()
  modal().querySelector('[data-minutes="5"]').click()
  modal().querySelector('[data-action="start-custom"]').click()

  assert.equal(starts.length, 1)
  assert.equal(starts[0].mode, 'custom')
  assert.equal(starts[0].size, 5)
  assert.equal(starts[0].seconds, 5 * 60)
  assert.equal(starts[0].hints, true)
})

// --- selection semantics ---------------------------------------------------
test('the selected questions are the bank and the size samples from it', () => {
  const bank = pool(['1'])
  const sampled = createQuiz({ pool: bank, size: 5, rng: () => 0.5 })
  assert.equal(sampled.items.length, Math.min(5, bank.length))
  assert.ok(sampled.items.every((question) => question.topic === '1'))

  const tiny = createQuiz({ pool: bank.slice(0, 3), size: 30, rng: () => 0.5 })
  assert.equal(tiny.items.length, 3)
})

// --- quiz timer ------------------------------------------------------------
let now = 5_000_000
Date.now = () => now
let interval = null
globalThis.setInterval = (fn) => {
  interval = fn
  return 1
}
globalThis.clearInterval = () => {
  interval = null
}
const tick = () => interval?.()

const mountCustom = ({ minutes = 15, size = 5, hints = true } = {}) => {
  const node = document.createElement('div')
  const state = { finishes: 0, exits: 0, report: null }
  now = 6_000_000
  const quiz = createQuiz({ pool: questions(), size })
  mountQuiz(node, {
    quiz,
    mode: 'custom',
    deadline: now + minutes * 60 * 1000,
    hints,
    onFinish: (report) => {
      state.finishes += 1
      state.report = report
    },
    onExit: () => {
      state.exits += 1
    },
  })
  return { node, state, quiz, deadline: now + minutes * 60 * 1000 }
}

test('the quiz and review expose the reading-size island and persist the choice', () => {
  localStorage.removeItem('study-text-size')
  document.documentElement.removeAttribute('data-reading')

  const quiz = createQuiz({ pool: pool(['1']), size: 5 })
  const quizNode = document.createElement('div')
  mountQuiz(quizNode, {
    quiz,
    mode: 'custom',
    deadline: Date.now() + 60_000,
    hints: true,
    onFinish: () => {},
    onExit: () => {},
    onProgress: () => {},
  })

  const island = quizNode.querySelector('.reading-island')
  assert.ok(island, 'the quiz carries the reading island')
  assert.ok(quizNode.querySelector('.question-prompt'), 'the statement scales')
  assert.ok(quizNode.querySelector('.question-option'), 'the options scale')
  assert.equal(island.querySelector('[data-reading-set="md"]').getAttribute('aria-pressed'), 'true')

  island.querySelector('[data-reading-set="lg"]').click()
  assert.equal(document.documentElement.getAttribute('data-reading'), 'lg')
  assert.equal(island.querySelector('[data-reading-set="lg"]').getAttribute('aria-pressed'), 'true')
  assert.equal(localStorage.getItem('study-text-size'), 'lg')

  const resultNode = document.createElement('div')
  mountResults(resultNode, {
    report: quiz.report(),
    config: { mode: 'custom', size: 5, seconds: 60, hints: true, topics: ['1'] },
    onDownload: () => {},
    onRetry: () => {},
    onRetryFailed: () => {},
    onNew: () => {},
  })
  assert.ok(resultNode.querySelector('.reading-island'), 'the review carries the reading island')
  const card = resultNode.querySelector('.review-card')
  assert.ok(card)
  assert.ok(card.querySelector('.question-prompt'))
  assert.ok(card.querySelector('.question-option'))

  localStorage.removeItem('study-text-size')
  document.documentElement.removeAttribute('data-reading')
})

test('a custom test counts down, keeps the hints and labels itself as a test', () => {
  const { node, quiz } = mountCustom()
  assert.match(node.textContent, /15:00/)
  assert.ok(node.textContent.includes('Ver pista'))
  assert.equal(node.querySelector('[aria-label="Tiempo restante del test"]') !== null, true)

  for (let i = 0; i < quiz.items.length - 1; i++) node.querySelector('[data-action="next"]').click()
  assert.ok(node.textContent.includes('Finalizar test'))
})

test('a custom test can run without hints', () => {
  const { node } = mountCustom({ hints: false })
  assert.ok(!node.textContent.includes('Ver pista'))
})

test('the five-minute warning only fires when the test is longer than five minutes', () => {
  const long = mountCustom({ minutes: 15 })
  toast.textContent = ''
  now = long.deadline - 301_000
  tick()
  assert.equal(toast.textContent, '')
  now = long.deadline - 300_000
  tick()
  assert.equal(toast.textContent, 'Quedan 5 minutos de test.')
  now = long.deadline - 60_000
  tick()
  assert.equal(toast.textContent, 'Queda 1 minuto de test.')

  const short = mountCustom({ minutes: 5 })
  toast.textContent = ''
  now = short.deadline - 300_000
  tick()
  assert.equal(toast.textContent, '')
  now = short.deadline - 60_000
  tick()
  assert.equal(toast.textContent, 'Queda 1 minuto de test.')
})

test('a custom test delivers itself at zero, once', () => {
  const { state, deadline } = mountCustom({ minutes: 5 })
  toast.textContent = ''
  now = deadline
  tick()
  tick()
  assert.equal(state.finishes, 1)
  assert.equal(toast.textContent, 'Se acabó el tiempo: el test se entrega solo.')
})

// --- saved session ---------------------------------------------------------
const fakeStorage = () => {
  const map = new Map()
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  }
}

test('a custom attempt keeps its mode in the local statistics', () => {
  const quiz = createQuiz({ pool: pool(['1']), size: 5 })
  const attempt = Stats.toAttempt(quiz.report(), Stats.MODES.custom)
  assert.equal(attempt.mode, 'custom')
  assert.equal(attempt.size, quiz.items.length)
})

test('the result hero separates a clear verdict badge from a labelled stats grid', () => {
  const quiz = createQuiz({ pool: pool(['1']), size: 5 })
  quiz.items.forEach((question, index) => quiz.select(index, question.answer))
  const node = document.createElement('div')
  mountResults(node, {
    report: quiz.report(),
    config: { mode: 'custom', size: 5, seconds: 5 * 60, hints: false, topics: ['1'] },
    onDownload: () => {},
    onRetry: () => {},
    onRetryFailed: () => {},
    onNew: () => {},
  })

  const verdict = node.querySelector('.result-verdict')
  assert.ok(verdict, 'the verdict badge exists')
  assert.equal(verdict.textContent.trim(), 'Apto')

  const stats = node.querySelector('.result-stats')
  assert.ok(stats, 'the metadata is a stats block, not a row of pills')
  const labels = stats.querySelectorAll('dt').map((entry) => entry.textContent)
  for (const label of ['Preguntas', 'Modo', 'Pistas', 'Temas', 'Mínimo', 'Fecha']) {
    assert.ok(labels.includes(label), `stats label ${label}`)
  }
  const values = stats.querySelectorAll('dd').map((entry) => entry.textContent)
  assert.ok(values.includes('A medida · 5 min'))
  assert.ok(values.includes('Sin pistas'))

  const failed = createQuiz({ pool: pool(['1']), size: 5 })
  const failedNode = document.createElement('div')
  mountResults(failedNode, {
    report: failed.report(),
    config: { mode: 'practice', size: 5, topics: ['1'] },
    onDownload: () => {},
    onRetry: () => {},
    onRetryFailed: () => {},
    onNew: () => {},
  })
  assert.equal(failedNode.querySelector('.result-verdict').textContent.trim(), 'No apto')
})

test('review cards attach the answer and rules directly with no hint toggle', () => {
  const quiz = createQuiz({ pool: pool(['1']), size: 5 })
  const node = document.createElement('div')
  mountResults(node, {
    report: quiz.report(),
    config: { mode: 'practice', size: 5, topics: ['1'] },
    onDownload: () => {},
    onRetry: () => {},
    onRetryFailed: () => {},
    onNew: () => {},
  })

  assert.equal(node.querySelectorAll('[data-action="hint"]').length, 0)
  const card = node.querySelector('.review-card')
  const aside = card.querySelector('aside')
  assert.ok(aside, 'the answer column lives on the right')
  assert.ok(aside.textContent.includes('Respuesta correcta'))
  assert.ok(aside.textContent.includes('Reglas'))
  assert.ok(aside.querySelectorAll('a').length > 0, 'rules are direct links')
})

test('a custom result labels the mode and keeps the repeat actions', () => {
  const quiz = createQuiz({ pool: pool(['1']), size: 5 })
  quiz.items.forEach((question, index) => quiz.select(index, question.answer))
  const node = document.createElement('div')
  mountResults(node, {
    report: quiz.report(),
    config: { mode: 'custom', size: 5, seconds: 5 * 60, hints: false, topics: ['1'] },
    onDownload: () => {},
    onRetry: () => {},
    onRetryFailed: () => {},
    onNew: () => {},
  })

  assert.ok(node.textContent.includes('A medida · 5 min'))
  assert.ok(node.textContent.includes('Sin pistas'))
  assert.equal(node.querySelectorAll('[data-action="retry"]').length, 1)
  assert.equal(node.querySelectorAll('[data-action="download"]').length, 1)
})

test('a paused custom session round-trips with its frozen remaining time', () => {
  const storage = fakeStorage()
  const session = {
    config: { mode: 'custom', size: 5, seconds: 15 * 60, hints: false, topics: ['1'], questionIds: ['1.1', '1.2'] },
    remaining: 10 * 60,
    expiresAt: Date.now() + ExamSession.SESSION_TTL_SECONDS * 1000,
    questionIds: ['1.1', '1.2'],
    selected: [['a'], []],
  }
  assert.equal(ExamSession.save(session, storage), true)
  assert.deepEqual(ExamSession.load(storage), session)
})
