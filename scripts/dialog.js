import { el, icon, reducedMotion } from './render.js'

// One close control for every dialog: the same 44px ghost icon button the
// Contenido modal uses. `label` only names it for assistive technology.
export const closeButton = (onClick, label) =>
  el(
    'button',
    {
      type: 'button',
      class: 'dialog-close',
      'aria-label': label || 'Cerrar',
      on: { click: onClick },
    },
    icon('close', 'h-4 w-4'),
  )

export const open = ({ id, labelledBy, className = '', overlayClass, children, onClose, initialFocus } = {}) => {
  if (id && document.getElementById(id)) return null

  const previousFocus = document.activeElement
  const previousOverflow = document.body.style.overflow
  const app = document.getElementById('app')
  const appAriaHidden = app ? app.getAttribute('aria-hidden') : null
  let closed = false

  const dialog = el(
    'div',
    {
      id,
      role: 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': labelledBy,
      class: className,
    },
    children,
  )

  const overlay = el(
    'div',
    {
      class:
        overlayClass ||
        `fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 sm:p-6${reducedMotion() ? '' : ' animate-fade-in'}`,
      on: {
        click: (event) => {
          if (event.target === overlay) close()
        },
      },
    },
    dialog,
  )

  const onKeydown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      close()
      return
    }
    if (event.key !== 'Tab') return

    const focusables = dialog.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )
    if (!focusables.length) return

    const first = focusables[0]
    const last = focusables[focusables.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  const close = () => {
    if (closed) return
    closed = true
    document.removeEventListener('keydown', onKeydown)
    document.body.style.overflow = previousOverflow
    if (overlay.parentNode) overlay.parentNode.removeChild(overlay)
    if (app) {
      if (appAriaHidden === null) app.removeAttribute('aria-hidden')
      else app.setAttribute('aria-hidden', appAriaHidden)
    }
    if (previousFocus && typeof previousFocus.focus === 'function') previousFocus.focus()
    // Run the owner's close hook last: it may want to move focus somewhere
    // better than the control that opened the dialog (e.g. back to the mode
    // that was selected before a cancel).
    if (typeof onClose === 'function') onClose()
  }

  document.body.style.overflow = 'hidden'
  document.addEventListener('keydown', onKeydown)
  document.body.appendChild(overlay)

  const target =
    initialFocus ||
    dialog.querySelector(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )
  if (target && typeof target.focus === 'function') target.focus()
  // The dialog lives outside #app, so hiding the page tree from assistive
  // technology keeps the modal as the only reachable content.
  if (app) app.setAttribute('aria-hidden', 'true')

  return { dialog, overlay, close }
}
