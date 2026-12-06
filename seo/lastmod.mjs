/**
 * Dates the sitemap can trust.
 *
 * `lastmod` has one job: move when the page bytes move. The dataset metadata
 * cannot do that. `tools/extract_catalog.py` stamps its own run date, so the
 * catalogue date is when the extractor ran, not when the page changed — and a
 * commit that rewrote every `<meta description>` moved one deadline and no
 * `lastmod` at all.
 *
 * Git knows when each input last changed, so the sitemap asks Git and falls back
 * to the dataset dates when the build has no history to read (a tarball deploy, a
 * shallow clone). The fallback is the old behaviour, so a build without git is
 * never worse than before this module existed.
 */

import { execFileSync } from 'node:child_process'

/** `%cs` is the committer date as `YYYY-MM-DD`, with no timezone ambiguity. */
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

const commitDate = (cwd, file) => {
  try {
    const out = execFileSync('git', ['log', '-1', '--format=%cs', '--', file], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    return ISO_DAY.test(out) ? out : null
  } catch {
    return null
  }
}

export const latestDate = (dates) => dates.filter((date) => date).sort().at(-1) || null

export const contentDates = ({ cwd, files, fallback = null }) =>
  latestDate(files.map((file) => commitDate(cwd, file))) || fallback

/**
 * Which inputs feed which pages. The template and the home document are shared
 * by everything, so a copy change moves every date; that is the truth, not a bug.
 * The home page also ships the app bundle, whose hashed file names Vite injects
 * into it, so its scripts and styles count as inputs too.
 */
export const pageLastmods = ({ cwd, data, rules }) => {
  const shared = ['seo/pages.mjs', 'index.html']
  const questions = ['data/questions.js']
  const rulebook = ['data/rules.js']
  const app = ['scripts', 'styles', 'vite.config.js']

  return {
    home: contentDates({
      cwd,
      files: [...shared, ...questions, ...rulebook, ...app],
      fallback: data.meta.generated,
    }),
    topics: contentDates({ cwd, files: [...shared, ...questions, ...rulebook], fallback: data.meta.generated }),
    rules: contentDates({ cwd, files: [...shared, ...rulebook, ...questions], fallback: rules.meta.generated }),
    clarifications: contentDates({ cwd, files: [...shared, ...rulebook], fallback: rules.meta.generated }),
    legal: contentDates({ cwd, files: shared, fallback: null }),
  }
}
