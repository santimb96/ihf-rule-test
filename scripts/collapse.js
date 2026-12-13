import { reducedMotion } from './render.js'

// Both collapsible panels (the hint box and the setup topic catalogue) slide
// open with `grid-template-rows: 0fr -> 1fr` and clip their inner wrapper,
// which is what makes the reveal work. The clip is also what cuts the panel
// short when the content grows after the reveal: a webfont swap, a re-wrap on
// resize, a zoom or a text-spacing override all make the inner box taller than
// the track resolved when the animation started, and the last line ends up
// drawn over the clip boundary. Once the slide finishes we hand the open track
// back to its content (`.settled` in styles.css).
const SETTLE_MS = 420 // the slowest reveal in styles.css runs for 0.35s

const settle = (panel) => {
  // A panel closed mid-reveal keeps its `0fr` track: never settle it.
  if (panel.classList.contains('open')) panel.classList.add('settled')
}

export const setPanelOpen = (panel, open) => {
  if (!panel) return

  if (!open) {
    // Drop the content-sized track first, so the collapse still transitions
    // from `1fr` instead of jumping from `auto`.
    panel.classList.remove('settled')
    void panel.offsetHeight // flush the layout between the two states
    panel.classList.remove('open')
    return
  }

  panel.classList.add('open')
  if (panel.classList.contains('settled')) return

  if (reducedMotion()) {
    settle(panel)
    return
  }

  let timer = null
  const finish = () => {
    panel.removeEventListener('transitionend', onEnd)
    if (timer) clearTimeout(timer)
    settle(panel)
  }
  const onEnd = (event) => {
    if (event.propertyName && event.propertyName !== 'grid-template-rows') return
    finish()
  }

  panel.addEventListener('transitionend', onEnd)
  // The fallback covers a panel that mounts already open (no transition runs)
  // and engines that never report the track transition.
  timer = setTimeout(finish, SETTLE_MS)
}
