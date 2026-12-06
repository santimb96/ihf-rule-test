/**
 * Builds the two files that only exist for machines:
 *
 * - `llms.txt`, a Markdown index of the site that some AI tools may read.
 * - `/.well-known/security.txt`, the RFC 9116 contact for vulnerability reports.
 *
 * Why generated instead of copied from `public/`: both depend on facts that only
 * exist once the pages do (titles, descriptions, routes) or on the calendar
 * (`Expires`). A static copy would drift from the catalogue or expire in silence,
 * and an expired `Expires` is worse than no file at all.
 *
 * `llms.txt` is a community proposal (llmstxt.org), not a standard: Google Search
 * ignores it and no vendor promises to read it. `robots.txt` stays the only crawl
 * control. Writing it costs one file and keeps the site ready for the tools that
 * do read it.
 *
 * The module is pure: it returns strings and never writes files.
 */

/** Page titles end with a section tail; an index entry keeps only the name. */
const TITLE_TAIL = /\s·\s.*$/

const titleOf = (html) => html.match(/<title>([^<]+)<\/title>/)?.[1] || ''

const descriptionOf = (html) => html.match(/<meta name="description" content="([^"]+)">/)?.[1] || ''

/** Order matters: the hub route and its children share the first matching section. */
const SECTIONS = [
  { heading: 'El test', matches: (route) => route === '/' },
  { heading: 'Temas del catálogo', matches: (route) => route.startsWith('/temas/') },
  { heading: 'Reglas de Juego', matches: (route) => route.startsWith('/reglas/') },
  { heading: 'Aclaraciones', matches: (route) => route.startsWith('/aclaraciones/') },
  {
    heading: 'Información legal',
    matches: (route) => ['/terminos/', '/cookies/', '/privacidad/'].includes(route),
  },
]

const DETAILS =
  'Herramienta de estudio para preparar los catálogos oficiales de preguntas de las ' +
  'Reglas de Juego de la IHF: test a medida, examen de 30 preguntas, corrección por ' +
  'respuesta y acceso a la directriz del reglamento en cada pregunta. Todo el contenido ' +
  'es estático y se lee sin cuenta ni instalación. Proyecto independiente, sin vinculación ' +
  'con la IHF, la RFEBM ni ninguna otra institución.'

export const buildLlmsTxt = ({ site, home, pages }) => {
  if (!home?.html) throw new Error('llms.txt needs the home page to open the index')

  const entries = [home, ...pages].map((page) => ({
    route: page.route,
    // Pages that know their full name expose it; the clipped `<title>` is the
    // fallback for the rest.
    label: page.label || titleOf(page.html).replace(TITLE_TAIL, ''),
    description: descriptionOf(page.html),
    url: new URL(page.route, site).href,
  }))

  const groups = SECTIONS.map((section) => ({
    heading: section.heading,
    entries: entries.filter((entry) => section.matches(entry.route)),
  }))

  const unmapped = entries.filter((entry) => !SECTIONS.some((section) => section.matches(entry.route)))
  if (unmapped.length) {
    groups.push({ heading: 'Otras páginas', entries: unmapped })
  }

  const body = groups
    .filter((group) => group.entries.length)
    .map((group) => {
      const items = group.entries
        .map((entry) => `- [${entry.label}](${entry.url}): ${entry.description}`)
        .join('\n')
      return `## ${group.heading}\n${items}`
    })
    .join('\n\n')

  return [
    `# ${titleOf(home.html)}`,
    '',
    `> ${descriptionOf(home.html)}`,
    '',
    DETAILS,
    '',
    body,
    '',
  ].join('\n')
}

/** RFC 9116 keeps `Expires` under a year, so the build date sets the horizon. */
const EXPIRES_DAYS = 300

const SECURITY_CONTACT = 'https://github.com/santimb96/ihf-rule-test/issues'

export const buildSecurityTxt = ({ site, now = new Date(), contact = SECURITY_CONTACT }) => {
  const expires = new Date(now.getTime() + EXPIRES_DAYS * 24 * 60 * 60 * 1000).toISOString()

  return `# Vulnerability disclosure for ${new URL(site).host}
# Generated at build time: Expires follows the build, so the file never rots.
Contact: ${contact}
Expires: ${expires}
Preferred-Languages: es, en
Canonical: ${new URL('/.well-known/security.txt', site).href}

# This is a study site. It has no accounts, no server and no database: every
# attempt stays in the visitor's browser. Reports about the published pages,
# the PDF report or the service worker are welcome in the repository above.
`
}
