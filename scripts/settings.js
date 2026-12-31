import { el } from './render.js'
import { open as openDialog, closeButton } from './dialog.js'

// The preferences modal: one place for the two settings that shape reading —
// the colour theme and the text size. The nav carries a gear (not a sun/moon
// toggle) precisely so every viewport has the same entry point.
//
// Both settings keep the same storage keys as before ('theme' and
// 'study-text-size'), so the theme bootstrap in index.html and the generated
// pages apply the same choice before the first paint. This modal is the only
// place where either setting is changed.

const THEME_KEY = 'theme'
const SIZE_KEY = 'study-text-size'
const SIZES = ['sm', 'md', 'lg']
const SIGNS = { sm: '−', md: '', lg: '+' }
const SIZE_LABELS = {
  sm: 'Texto más pequeño',
  md: 'Texto normal',
  lg: 'Texto más grande',
}

// The sun and moon the nav toggle wore before the gear took its place.
const SUN_PATH =
  'M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z'
const MOON_PATH =
  'M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z'

const svg = (path) =>
  `<svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${path}"/></svg>`

const isDark = () => globalThis.document?.documentElement.classList.contains('dark')

const storedSize = () => {
  try {
    const value = globalThis.localStorage?.getItem(SIZE_KEY)
    return value === 'sm' || value === 'lg' ? value : 'md'
  } catch {
    return 'md'
  }
}

const applyTheme = (dark) => {
  globalThis.document?.documentElement.classList.toggle('dark', dark)
  try {
    globalThis.localStorage?.setItem(THEME_KEY, dark ? 'dark' : 'light')
  } catch {
    // Private mode or a full quota: the choice still applies to this screen.
  }
}

const applySize = (size) => {
  const root = globalThis.document?.documentElement
  if (root) {
    if (size === 'md') root.removeAttribute('data-reading')
    else root.setAttribute('data-reading', size)
  }
  try {
    globalThis.localStorage?.setItem(SIZE_KEY, size)
  } catch {
    // Same as above: the choice still applies to this screen.
  }
}

export const openSettings = () => {
  let size = storedSize()
  const themeButtons = {}
  const sizeButtons = {}

  const syncTheme = () => {
    const dark = isDark()
    themeButtons.light.setAttribute('aria-pressed', String(!dark))
    themeButtons.dark.setAttribute('aria-pressed', String(dark))
  }

  const syncSize = () => {
    SIZES.forEach((value) => {
      sizeButtons[value]?.setAttribute('aria-pressed', String(value === size))
    })
  }

  const themeOption = (mode, label, path) => {
    const button = el(
      'button',
      {
        type: 'button',
        class: 'settings-option',
        'aria-pressed': 'false',
        'data-settings-theme': mode,
        on: {
          click: () => {
            applyTheme(mode === 'dark')
            syncTheme()
          },
        },
      },
      el('span', { class: 'settings-option__icon', html: svg(path) }),
      el('span', { class: 'settings-option__label', text: label }),
    )
    themeButtons[mode] = button
    return button
  }

  const sizeButton = (value) => {
    const button = el(
      'button',
      {
        type: 'button',
        class: `settings-size settings-size--${value}`,
        'aria-pressed': 'false',
        'data-reading-set': value,
        'aria-label': SIZE_LABELS[value],
        on: {
          click: () => {
            size = value
            applySize(value)
            syncSize()
          },
        },
      },
      el(
        'span',
        { class: 'settings-size__sample', 'aria-hidden': 'true' },
        el('span', { class: 'settings-size__glyph', text: 'A' }),
        SIGNS[value]
          ? el('span', { class: 'settings-size__sign', text: SIGNS[value] })
          : null,
      ),
    )
    sizeButtons[value] = button
    return button
  }

  const group = (labelledBy, children) =>
    el(
      'div',
      { role: 'group', 'aria-labelledby': labelledBy, class: 'settings-group' },
      children,
    )

  const section = (id, text, control) => [
    el('p', { id, class: 'settings-modal__label', text }),
    control,
  ]

  syncSize()

  const dialog = openDialog({
    id: 'settings-dialog',
    labelledBy: 'settings-title',
    className:
      'settings-modal w-full max-w-md rounded-md bg-white p-5 shadow-lift dark:bg-slate-900 sm:p-6',
    children: [
      el(
        'div',
        { class: 'dialog-header flex items-start justify-between gap-4' },
        el(
          'div',
          {},
          el('h2', {
            id: 'settings-title',
            class: 'font-display text-xl font-bold text-ink',
            text: 'Preferencias',
          }),
          el('p', {
            class: 'mt-1 text-sm leading-relaxed text-slate-500 dark:text-slate-400',
            text: 'El tema y el tamaño se guardan en este navegador.',
          }),
        ),
        closeButton(() => dialog?.close(), 'Cerrar'),
      ),
      el(
        'div',
        { class: 'mt-5 flex flex-col gap-5 sm:mt-6' },
        section(
          'settings-theme-label',
          'Tema',
          group('settings-theme-label', [
            themeOption('light', 'Claro', SUN_PATH),
            themeOption('dark', 'Oscuro', MOON_PATH),
          ]),
        ),
        [
          ...section(
            'settings-size-label',
            'Tamaño del texto',
            group('settings-size-label', SIZES.map(sizeButton)),
          ),
          el(
            'div',
            { class: 'settings-preview', 'aria-hidden': 'true' },
            el('p', {
              class: 'settings-preview__text',
              text: 'Así se verá el texto de las preguntas y las reglas.',
            }),
          ),
        ],
      ),
    ],
  })

  syncTheme()
  syncSize()
}
