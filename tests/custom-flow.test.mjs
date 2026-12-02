import test from 'node:test'
import assert from 'node:assert/strict'
import { installFakeDom, seedToast } from './helpers/fake-dom.mjs'

// End-to-end custom test on a fake DOM: setup → modal → timed quiz → saved
// session → resume. Exercises the real main.js wiring.

const { document, localStorage } = installFakeDom()
seedToast(document)

const screen = (id, className = 'screen') => {
  const node = document.createElement('div')
  node.setAttribute('id', id)
  if (className) node.className = className
  document.body.appendChild(node)
  return node
}

const setup = screen('screen-setup', 'screen')
const quizScreen = screen('screen-quiz', 'screen hidden')
screen('screen-results', 'screen hidden')

// The quiz starts a real interval: keep the test process from hanging on it.
globalThis.setInterval = () => 1
globalThis.clearInterval = () => {}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const waitFor = async (root, selector, tries = 120) => {
  for (let i = 0; i < tries; i++) {
    const node = root.querySelector(selector)
    if (node) return node
    await wait(25)
  }
  return null
}

const { load, questions } = await import('../scripts/data.js')
await load()
await import('../scripts/main.js')
document.dispatch('DOMContentLoaded')

test('the setup opens the custom modal and starts a timed test', async () => {
  const custom = await waitFor(setup, '[data-mode="custom"]')
  assert.ok(custom, 'setup mounted')
  custom.click()

  const startCustom = await waitFor(document.body, '[data-action="start-custom"]')
  assert.ok(startCustom, 'custom modal opened')
  assert.ok(document.getElementById('custom-test'))

  const modal = document.getElementById('custom-test')
  assert.ok(modal)
  modal.querySelector('[data-size="5"]').click()
  modal.querySelector('[data-minutes="5"]').click()
  startCustom.click()

  const option = await waitFor(quizScreen, '[role="checkbox"]')
  assert.ok(option, 'quiz mounted')
  assert.ok(!quizScreen.classList.contains('hidden'))
  assert.ok(setup.classList.contains('hidden'))

  const saved = JSON.parse(localStorage.getItem('ihf.exam.v1'))
  assert.ok(saved, 'timed session saved')
  assert.equal(saved.config.mode, 'custom')
  assert.equal(saved.config.seconds, 300)
  assert.equal(saved.config.hints, true)
  assert.equal(saved.questionIds.length, 5)
  assert.equal(saved.selected.length, 5)
  assert.ok(saved.remaining > 0 && saved.remaining <= 300)
  assert.ok(saved.expiresAt > Date.now())
  assert.match(quizScreen.textContent, /05:00/)
  assert.ok(quizScreen.textContent.includes('Ver pista'))
})

test('answering a custom question updates the saved session', async () => {
  quizScreen.querySelector('[role="checkbox"]').click()
  await wait(80)
  const saved = JSON.parse(localStorage.getItem('ihf.exam.v1'))
  assert.equal(saved.selected.filter((letters) => letters.length).length, 1)
})

test('leaving a custom test pauses it instead of throwing it away', async () => {
  quizScreen.querySelector('[data-action="exit"]').click()
  await wait(50)
  const confirm = document.getElementById('quiz-confirm')
  assert.ok(confirm)
  assert.ok(confirm.textContent.includes('reanudarlo durante 24 h'))
  confirm.querySelectorAll('button').find((button) => button.textContent.includes('Salir y guardar')).click()
  await wait(300)

  const paused = JSON.parse(localStorage.getItem('ihf.exam.v1'))
  assert.ok(paused, 'the session survives the exit')
  assert.equal(paused.config.mode, 'custom')
  assert.ok(paused.remaining > 0 && paused.remaining <= 300)
  assert.ok(paused.expiresAt > Date.now())
  assert.ok(!setup.classList.contains('hidden'))
  assert.match(setup.textContent, /Tienes un test a medias/)
})

test('resuming a paused custom test keeps its frozen remaining time', async () => {
  const paused = JSON.parse(localStorage.getItem('ihf.exam.v1'))
  assert.ok(paused && paused.remaining > 0)

  setup.querySelector('[data-action="resume-session"]').click()
  const option = await waitFor(quizScreen, '[role="checkbox"]')
  assert.ok(option, 'paused test resumed')

  const clock = (seconds) => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
  const timer = quizScreen.querySelector('[aria-label="Tiempo restante del test"]').textContent
  assert.match(timer, new RegExp(clock(paused.remaining)))
  assert.ok(localStorage.getItem('ihf.exam.v1'), 'the resumed session is saved again')
})

test('a saved custom session is offered and resumes with its clock', async () => {
  quizScreen.textContent = ''
  const [first, second] = questions()
  localStorage.setItem(
    'ihf.exam.v1',
    JSON.stringify({
      v: 1,
      tab: 'test-tab',
      config: { mode: 'custom', seconds: 600, size: 2, topics: ['1'], hints: true, questionIds: [first.id, second.id] },
      remaining: 600,
      expiresAt: Date.now() + 24 * 60 * 60 * 1000,
      questionIds: [first.id, second.id],
      selected: [first.answer.slice(), []],
    }),
  )

  document.dispatch('DOMContentLoaded')
  await wait(200)

  assert.match(setup.textContent, /Tienes un test a medias/)
  setup.querySelector('[data-action="resume-session"]').click()

  const option = await waitFor(quizScreen, '[role="checkbox"]')
  assert.ok(option, 'resumed into the quiz')
  assert.match(quizScreen.textContent, /10:00/)
  assert.match(quizScreen.textContent, /1 de 2 respondidas/)
})
