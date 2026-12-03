import { load, pool, questions } from './data.js'
import { createQuiz } from './quiz.js'
import { el, icon, showScreen, toast } from './render.js'
import { mount as mountSetup } from './screens/setup.js'
import * as Stats from './stats.js'
import { EXAM, remainingSeconds } from './timer.js'
import { openBriefing } from './exam-briefing.js'
import * as ExamSession from './exam-session.js'

// Each screen is its own chunk: the first paint only pays for setup, and the
// quiz, results, statistics and PDF pipeline load on the first click that
// needs them. A failed load is retried by the next click.
const CHUNKS = {
  quiz: () => import('./screens/quiz.js'),
  results: () => import('./screens/results.js'),
  stats: async () => {
    await load()
    return import('./screens/stats.js')
  },
  pdf: () => import('./pdf.js'),
  pdfViewer: () => import('./pdf-modal.js'),
}

const chunkLoads = {}

const loadChunk = (name) => {
  if (!chunkLoads[name]) {
    chunkLoads[name] = CHUNKS[name]().catch((error) => {
      delete chunkLoads[name]
      throw error
    })
  }
  return chunkLoads[name]
}

const state = { config: null, quiz: null, report: null, startTime: null, elapsedTime: 0 }
let starting = false

const screenNode = (id) => document.getElementById(id)

// The progress entry point lives in the header: it is global to the three
// screens and only exists once this browser holds at least one attempt.
const renderHeaderStatsButton = () => {
  const host = document.getElementById('header-actions')
  if (!host) return

  const existing = document.getElementById('stats-toggle')
  if (!Stats.all().length) {
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing)
    return
  }
  if (existing) return

  const button = el(
    'button',
    {
      type: 'button',
      id: 'stats-toggle',
      'data-action': 'stats',
      'aria-label': 'Mis estadísticas',
      class:
        'inline-flex h-11 items-center justify-center gap-2 rounded border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-600 shadow-sm transition hover:border-brand-300 hover:bg-slate-50 hover:text-brand-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-700 dark:hover:text-white',
      on: {
        click: () => {
          loadChunk('stats')
            .then(({ open }) => {
              open({
                onCleared: () => {
                  if (button.parentNode) button.parentNode.removeChild(button)
                },
              })
            })
            .catch(() => {
              toast('No se pudieron cargar las estadísticas. Vuelve a intentarlo.')
            })
        },
      },
      kids: [icon('chart', 'h-5 w-5 shrink-0'), el('span', { class: 'hidden sm:inline', text: 'Estadísticas' })],
    },
  )

  host.appendChild(button)
}

const showSetup = () => {
  renderHeaderStatsButton()
  showScreen('screen-setup')
  // An exam in progress survives a reload; the setup offers to resume it.
  const resume = ExamSession.load()
  mountSetup(screenNode('screen-setup'), {
    onStart: (config) => {
      state.config = config
      startQuiz(config)
    },
    resume,
    onResume: () => resumeExam(resume),
    onDiscardResume: () => {
      ExamSession.clear()
      showSetup()
    },
  })
}

const resumeExam = (session) => {
  load()
    .then(() => {
      const byId = new Map(questions().map((question) => [question.id, question]))
      const pairs = session.questionIds
        .map((id, index) => ({ question: byId.get(id), letters: session.selected[index] }))
        .filter((pair) => pair.question)
      if (!pairs.length) {
        ExamSession.clear()
        toast('El test guardado ya no se puede reanudar.')
        showSetup()
        return
      }
      // Older saved sessions predate custom tests: they are exams.
      const saved = session.config.mode
      const kind = saved === 'custom' ? 'custom' : saved === 'practice' ? 'practice' : 'exam'
      // A paused custom test can expire while the setup is open; the session
      // was live when the screen mounted, so re-check before resuming.
      if (kind === 'custom' && !(session.expiresAt > Date.now())) {
        ExamSession.clear()
        toast('El test guardado ha caducado. Configúralo de nuevo.')
        showSetup()
        return
      }
      state.config = session.config
      launchQuiz({
        size: pairs.length,
        kind,
        statsMode: kind === 'exam' ? Stats.MODES.exam : kind === 'custom' ? Stats.MODES.custom : Stats.MODES.full,
        restore: {
          items: pairs.map((pair) => pair.question),
          selected: pairs.map((pair) => pair.letters),
          ...(kind === 'custom' ? { remaining: session.remaining } : kind === 'exam' ? { deadline: session.deadline } : {}),
        },
      })
    })
    .catch(() => {
      toast('No se pudo cargar el catálogo de preguntas. Revisa tu conexión y vuelve a intentarlo.')
    })
}

const startQuiz = (config) => {
  // Every exam passes the rules first, whichever button started it.
  const run = () => {
    // The dataset is a separate chunk: fetch it before the attempt is built, so
    // the first paint never pays for the catalogue.
    load()
      .then(() => {
        const kind = config.mode === 'exam' ? 'exam' : config.mode === 'custom' ? 'custom' : 'practice'
        const statsMode =
          kind === 'exam' ? Stats.MODES.exam : kind === 'custom' ? Stats.MODES.custom : Stats.MODES.full

        // A custom test runs on the exact bank chosen in the modal, not on a
        // topic filter: the ids are the contract.
        if (kind === 'custom') {
          const byId = new Map(questions().map((question) => [question.id, question]))
          const bank = (config.questionIds || []).map((id) => byId.get(id)).filter(Boolean)
          if (!bank.length) {
            toast('Las preguntas de este test ya no están en el catálogo. Configúralo de nuevo.')
            showSetup()
            return
          }
          launchQuiz({ pool: bank, size: config.size, kind, statsMode })
          return
        }

        launchQuiz({ pool: pool(config.topics), size: config.size, kind, statsMode })
      })
      .catch(() => {
        toast('No se pudo cargar el catálogo de preguntas. Revisa tu conexión y vuelve a intentarlo.')
      })
  }
  if (config.mode === 'exam') openBriefing(run)
  else run()
}

// One mount for every path (practice, exam, custom, a resume and the retry of
// the misses) so the attempt is recorded in a single place.
const launchQuiz = ({ pool: pool_, size, kind, statsMode, restore = null }) => {
  if (starting) return
  starting = true

  loadChunk('quiz')
    .then(({ mount: mountQuiz }) => {
      starting = false
      const seconds =
        kind === 'exam'
          ? EXAM.seconds
          : kind === 'custom'
            ? Math.max(60, Math.round(Number(state.config?.seconds) || 15 * 60))
            : 0
      const timed = seconds > 0
      const custom = kind === 'custom'
      const showHints = kind === 'exam' ? false : custom ? state.config?.hints !== false : true
      state.quiz = restore
        ? createQuiz({ items: restore.items, restored: restore.selected })
        : createQuiz({ pool: pool_, size })
      // A custom test freezes its own countdown: on resume the deadline is a
      // new local instant built from the saved remaining. The exam keeps its
      // absolute deadline and never pauses.
      const deadline = timed
        ? custom
          ? Date.now() + (restore?.remaining ?? seconds) * 1000
          : restore?.deadline ?? Date.now() + seconds * 1000
        : null
      state.startTime = Date.now()
      state.elapsedTime = 0
      const persist = () => {
        const now = Date.now()
        const answers = {
          questionIds: state.quiz.items.map((question) => question.id),
          selected: state.quiz.items.map((_, index) => state.quiz.selected(index)),
        }
        // Practice has no clock: its answers live for 24 h so a reload can offer
        // them back, but the slot never blocks forever.
        if (!timed) {
          ExamSession.save({
            config: state.config,
            expiresAt: now + ExamSession.SESSION_TTL_SECONDS * 1000,
            ...answers,
          })
          return
        }
        if (custom) {
          ExamSession.save({
            config: state.config,
            remaining: remainingSeconds(deadline, now),
            expiresAt: now + ExamSession.SESSION_TTL_SECONDS * 1000,
            ...answers,
          })
          return
        }
        ExamSession.save({ config: state.config, deadline, ...answers })
      }
      showScreen('screen-quiz')
      mountQuiz(screenNode('screen-quiz'), {
        quiz: state.quiz,
        mode: kind,
        deadline,
        hints: showHints,
        onProgress: persist,
        onFinish: (report) => {
          ExamSession.clear()
          const left = timed ? remainingSeconds(deadline, Date.now()) : 0
          const used = timed ? Math.max(0, seconds - left) : Math.floor((Date.now() - state.startTime) / 1000)
          state.elapsedTime = timed ? Math.min(used, seconds) : used
          report.elapsedTime = state.elapsedTime
          state.report = report
          recordAttempt(report, statsMode)
          showResults()
        },
        onExit: () => {
          // A custom test pauses; an exam is explicitly discarded; practice
          // must not clear a timed attempt saved from another flow.
          if (custom) persist()
          else if (kind === 'exam') ExamSession.clear()
          showSetup()
        },
      })
      persist()
    })
    .catch(() => {
      starting = false
      toast('No se pudo cargar el test. Revisa tu conexión y vuelve a intentarlo.')
    })
}

const recordAttempt = (report, mode) => {
  Stats.record(Stats.toAttempt(report, mode))
}

const showResults = () => {
  renderHeaderStatsButton()
  loadChunk('results')
    .then(({ mount: mountResults }) => {
      showScreen('screen-results')
      mountResults(screenNode('screen-results'), {
        report: state.report,
        config: state.config,
        onDownload: (done) => {
          const finish = done || (() => {})
          loadChunk('pdf')
            .then(({ generate }) => generate(state.report, state.config))
            .then((name) => {
              if (name) toast(`PDF generado: ${name}`)
              finish()
            })
            .catch(() => {
              toast('No se pudo generar el PDF. Vuelve a intentarlo.')
              finish()
            })
        },
        onRetry: () => {
          startQuiz(state.config)
        },
        onRetryFailed: () => {
          const failed = state.report.results
            .filter((result) => !result.correct)
            .map((result) => result.question)
          const size = Math.min(state.config.size, failed.length)
          state.config = { ...state.config, size, mode: 'practice' }
          launchQuiz({ pool: failed, size, kind: 'practice', statsMode: Stats.MODES.retry })
        },
        onNew: showSetup,
      })
    })
    .catch(() => {
      toast('No se pudieron cargar los resultados. Revisa tu conexión y vuelve a intentarlo.')
    })
}

// Every PDF link in the app (rule chips, the footer sources) opens in the
// in-app viewer instead of a new tab. Modified clicks keep the browser default.
const interceptPdfLinks = () => {
  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0) return
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return

    const link = event.target?.closest?.('a[href]')
    if (!link) return
    if (link.closest('[role="dialog"]')) return

    const href = link.getAttribute('href') || ''
    if (!/\.pdf(?:[?#]|$)/i.test(href)) return

    event.preventDefault()
    loadChunk('pdfViewer')
      .then(({ open }) => {
        open({ url: href, title: link.textContent.trim() })
      })
      .catch(() => {
        globalThis.location.href = href
      })
  })
}

const boot = () => {
  openOffline()
  showSetup()
  interceptPdfLinks()

  const toggle = document.getElementById('theme-toggle')
  if (!toggle) return

  const syncThemeLabel = () => {
    const isDark = document.documentElement.classList.contains('dark')
    toggle.setAttribute('aria-pressed', String(isDark))
    toggle.setAttribute('aria-label', isDark ? 'Activar tema claro' : 'Activar tema oscuro')
  }

  syncThemeLabel()
  toggle.addEventListener('click', () => {
    const isDark = document.documentElement.classList.toggle('dark')
    try {
      localStorage.setItem('theme', isDark ? 'dark' : 'light')
    } catch {
      // Private mode or a full quota: the choice still applies to this page.
    }
    syncThemeLabel()
  })
}

document.addEventListener('DOMContentLoaded', boot)

// The header link is plain markup so every generated page has it; here the app
// turns it into a dialog. The module is loaded on demand: the download panel
// costs nothing until someone asks for it.
const OFFLINE_HASH = '#sin-conexion'
function openOffline () {
  if ((window.location?.hash || '') !== OFFLINE_HASH) return
  import('./offline.js')
    .then(({ openOfflineDialog }) => openOfflineDialog())
    .catch(() => {})
}
window.addEventListener('hashchange', openOffline)

// The catalogue is static and small: a service worker keeps it usable in a
// gym or a changing room with no signal. Navigation stays network-first, so a
// fresh deploy is never hidden behind the cache.
if (import.meta.env?.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Registration is an enhancement: without it the site works as before.
    })
  })
}
