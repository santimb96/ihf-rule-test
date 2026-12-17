import { chips, rulesUrl } from './data.js'
import { el, icon } from './render.js'
import { setPanelOpen } from './collapse.js'

const chipNode = (chip) => {
  const className =
    'inline-flex items-center gap-1.5 rounded border border-amber-200/80 bg-white/70 px-2 py-0.5 font-display text-xs font-medium tabular-nums text-amber-900 transition hover:border-amber-300 hover:bg-amber-100/70 dark:border-amber-700/50 dark:bg-slate-900/40 dark:text-amber-200 dark:hover:border-amber-600 dark:hover:bg-amber-950/40'

  if (!chip.page) return el('span', { class: className, text: chip.label })

  return el('a', {
    class: className,
    href: rulesUrl(chip.page),
    target: '_blank',
    rel: 'noopener',
    title: `Abrir las Reglas de Juego en la página ${chip.page}`,
    text: chip.label,
  })
}

export const create = (question) => {
  const questionChips = chips(question)
  const firstLink = questionChips.find((chip) => chip.page)

  const label = el('span', { text: 'Ver pista' })
  let open = false

  const rulesLink = firstLink
    ? el('a', {
      class:
        'inline-flex shrink-0 items-center gap-1.5 rounded border border-amber-200/80 bg-white/80 px-3 py-1.5 text-xs font-semibold text-amber-800 transition hover:border-amber-300 hover:bg-amber-100/70 dark:border-amber-700/50 dark:bg-slate-900/40 dark:text-amber-200 dark:hover:border-amber-600 dark:hover:bg-amber-950/40',
      href: rulesUrl(firstLink.page),
      target: '_blank',
      rel: 'noopener',
      kids: [icon('doc', 'h-4 w-4'), 'Ver en las Reglas de Juego'],
    })
    : null

  const panel = el(
    'div',
    { class: 'hint-panel' },
    el(
      'div',
      null,
      el(
        'div',
        {
          class:
            'mt-4 hint-box rounded-md border border-amber-200/70 bg-amber-50/60 p-4 animate-fade-in dark:border-amber-800/50 dark:bg-amber-950/20',
        },
        el(
          'div',
          { class: 'flex flex-wrap items-start justify-between gap-3' },
          el(
            'div',
            { class: 'min-w-0' },
            el('p', {
              class: 'font-display text-sm font-semibold text-amber-900 dark:text-amber-200',
              text: 'Directrices de la respuesta',
            }),
            el('div', { class: 'mt-2 flex flex-wrap gap-1.5', kids: questionChips.map((chip) => chipNode(chip)) }),
          ),
          rulesLink,
        ),
        el('p', {
          class: 'reading-hint mt-3 max-w-xl text-slate-600 dark:text-slate-300',
          text: 'El catálogo de respuestas cita estas directrices como fundamento de la respuesta correcta.',
        }),
      ),
    ),
  )

  const button = el(
    'button',
    {
      type: 'button',
      'aria-expanded': 'false',
      'data-action': 'hint',
      class:
        'hint-link inline-flex items-center gap-1.5 rounded border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-xs font-semibold text-amber-800 transition hover:border-amber-300 hover:bg-amber-100/80 active:translate-y-px dark:border-amber-700/60 dark:bg-amber-950/30 dark:text-amber-200 dark:hover:bg-amber-950/50',
      on: {
        click: () => {
          open = !open
          setPanelOpen(panel, open)
          button.setAttribute('aria-expanded', String(open))
          label.textContent = open ? 'Ocultar pista' : 'Ver pista'
          if (open) {
            setTimeout(() => {
              panel.scrollIntoView({ behavior: 'smooth', block: 'center' })
            }, 120)
          }
        },
      },
      kids: [icon('bulb', 'h-3.5 w-3.5'), label],
    },
  )

  return { button, panel }
}
