import { el } from './render.js'

// Same preference and island as the generated study pages. The attribute lives
// on <html>; the CSS variable it drives scales the question and hint copy.
const STORAGE_KEY = 'study-text-size'
const SIZES = ['sm', 'md', 'lg']
const SIGNS = { sm: '−', md: '', lg: '+' }
const LABELS = {
  sm: 'Texto más pequeño',
  md: 'Texto normal',
  lg: 'Texto más grande',
}

let labelCounter = 0

const storedSize = () => {
  try {
    const value = globalThis.localStorage?.getItem(STORAGE_KEY)
    return value === 'sm' || value === 'lg' ? value : 'md'
  } catch {
    return 'md'
  }
}

const applySize = (size) => {
  const root = globalThis.document?.documentElement
  if (!root) return 'md'
  if (size === 'md') root.removeAttribute('data-reading')
  else root.setAttribute('data-reading', size)
  return size
}

export const createReadingIsland = ({ visible = 'scroll', inline = false } = {}) => {
  const labelId = `reading-size-label-${++labelCounter}`
  let current = applySize(storedSize())
  const buttons = {}

  const sync = () => {
    SIZES.forEach((size) => {
      buttons[size]?.setAttribute('aria-pressed', String(size === current))
    })
  }

  const setSize = (size) => {
    current = applySize(size)
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, size)
    } catch {
      // Private mode or a full quota: the choice still applies to this screen.
    }
    sync()
  }

  const button = (value) => {
    const control = el(
      'button',
      {
        type: 'button',
        'data-reading-set': value,
        'aria-pressed': String(value === current),
        'aria-label': LABELS[value],
        class: `reading-island__button reading-island__button--${value}`,
        on: { click: () => setSize(value) },
      },
      el(
        'span',
        { class: 'reading-island__sample', 'aria-hidden': 'true' },
        el('span', { class: 'reading-island__glyph', text: 'A' }),
        SIGNS[value] ? el('span', { class: 'reading-island__sign', text: SIGNS[value] }) : null,
      ),
    )
    buttons[value] = control
    return control
  }

  const island = el(
    'div',
    {
      class: `reading-island${inline ? ' reading-island--inline' : ''}`,
      'data-reading-island': '',
    },
    el('span', { id: labelId, class: 'reading-island__label', text: 'Tamaño del texto' }),
    el('span', { class: 'reading-island__divider', 'aria-hidden': 'true' }),
    el(
      'div',
      {
        role: 'group',
        'aria-labelledby': labelId,
        'data-reading-control': '',
        class: 'reading-island__group',
      },
      SIZES.map(button),
    ),
  )

  sync()

  if (inline || visible === 'always') {
    island.classList.add('is-visible')
  } else {
    const syncIsland = () => {
      island.classList.toggle('is-visible', (globalThis.window?.scrollY ?? 0) > 120)
    }
    let frame = 0
    const schedule = () => {
      if (frame) return
      frame = globalThis.requestAnimationFrame(() => {
        frame = 0
        syncIsland()
      })
    }
    globalThis.window?.addEventListener?.('scroll', schedule, { passive: true })
    globalThis.window?.addEventListener?.('resize', schedule)
    syncIsland()
  }

  return island
}
