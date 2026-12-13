import test from 'node:test'
import assert from 'node:assert/strict'
import { installFakeDom } from './helpers/fake-dom.mjs'

const { document } = installFakeDom()
const { setPanelOpen } = await import('../scripts/collapse.js')

// The clip that makes the reveal work is also what cuts an open panel short
// when its content grows afterwards. Settling on `auto` is the guard, so these
// cases pin the class contract styles.css relies on.
const panel = () => {
  const node = document.createElement('div')
  node.className = 'hint-panel'
  node.appendChild(document.createElement('div'))
  return node
}

test('a closed panel drops both classes before it transitions shut', () => {
  const node = panel()
  setPanelOpen(node, true)
  node.dispatch('transitionend', { propertyName: 'grid-template-rows' })
  assert.ok(node.classList.contains('settled'))

  setPanelOpen(node, false)
  assert.ok(!node.classList.contains('settled'), 'the track must be `1fr` again for the collapse')
  assert.ok(!node.classList.contains('open'))
})

test('the reveal settles only when the track transition ends', () => {
  const node = panel()
  setPanelOpen(node, true)
  assert.ok(node.classList.contains('open'))
  assert.ok(!node.classList.contains('settled'), 'settling at once would cancel the slide')

  node.dispatch('transitionend', { propertyName: 'opacity' })
  assert.ok(!node.classList.contains('settled'), 'the opacity transition must not settle it')

  node.dispatch('transitionend', { propertyName: 'grid-template-rows' })
  assert.ok(node.classList.contains('settled'))
})

test('a panel closed mid-reveal never settles open', () => {
  const node = panel()
  setPanelOpen(node, true)
  setPanelOpen(node, false)
  node.dispatch('transitionend', { propertyName: 'grid-template-rows' })
  assert.ok(!node.classList.contains('settled'))
  assert.ok(!node.classList.contains('open'))
})
