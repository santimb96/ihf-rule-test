// Regression: rule references in the per-question review and the hint panel
// must always open the official PDF — never the /reglas section pages.
import test from 'node:test'
import assert from 'node:assert/strict'
import { installFakeDom, seedToast } from './helpers/fake-dom.mjs'

installFakeDom()
seedToast(document)

const { load, topics, pool, chips, rulesPdfUrl } = await import('../scripts/data.js')
await load()
const { createQuiz } = await import('../scripts/quiz.js')
const { mount: mountResults } = await import('../scripts/screens/results.js')
const { create: createHint } = await import('../scripts/hint.js')

const ALL_TOPICS = topics().map((topic) => topic.id)
const PDF = 'documents/reglamento.pdf'

const sampleQuiz = (size = 30) => {
  const quiz = createQuiz({ pool: pool(ALL_TOPICS), size, rng: () => 0.5 })
  // Answer everything correctly: a passed report keeps the "all" filter, so
  // every review card (and its references) is mounted.
  quiz.items.forEach((question, index) => quiz.select(index, question.answer))
  return quiz
}

test('rulesPdfUrl always returns the official PDF, with or without a page', () => {
  assert.equal(rulesPdfUrl(null), PDF)
  assert.equal(rulesPdfUrl(9), `${PDF}#page=9`)
})

test('every rule reference in the per-question review opens the PDF, never /reglas', () => {
  const quiz = sampleQuiz()
  const node = document.createElement('div')
  mountResults(node, {
    report: quiz.report(),
    config: { size: quiz.items.length, topics: ALL_TOPICS, mode: 'practice' },
    onDownload: () => {},
    onRetry: () => {},
    onRetryFailed: () => {},
    onNew: () => {},
  })

  const anchors = node.querySelectorAll('a')
  for (const anchor of anchors) {
    assert.doesNotMatch(anchor.getAttribute('href') || '', /^\/reglas\b/, 'no review link may point at /reglas')
  }

  const pdfAnchors = anchors.filter((anchor) => (anchor.getAttribute('href') || '').startsWith(PDF))
  assert.ok(pdfAnchors.length > 0, 'the review must render PDF references')

  for (const question of quiz.items) {
    for (const chip of chips(question)) {
      const link = node
        .querySelectorAll('a')
        .find((anchor) => anchor.getAttribute('aria-label') === chip.label)
      assert.ok(link, `review shows a reference for ${question.id} ${chip.label}`)
      assert.equal(link.getAttribute('href'), rulesPdfUrl(chip.page))
    }
  }
})

test('the hint panel links every rule chip to the official PDF', () => {
  const quiz = sampleQuiz()
  let linked = 0
  for (const question of quiz.items) {
    const { panel } = createHint(question)
    const anchors = panel.querySelectorAll('a')
    for (const anchor of anchors) {
      assert.match(anchor.getAttribute('href') || '', /^documents\/reglamento\.pdf/, 'hint links only to the PDF')
      linked += 1
    }
  }
  assert.ok(linked > 0, 'the hint panel must render PDF links')
})
