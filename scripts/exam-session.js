// The timed attempt in progress, kept in localStorage so a reload does not
// throw away the answers. Storage is injected in tests.
//
// Two contracts share the slot:
// - an exam has an absolute deadline and its clock never stops, so coming back
//   after the deadline is impossible (the current official exam rule);
// - a custom test stores its remaining seconds and freezes the countdown when
//   it is left, with a separate 24 h expiry so a paused attempt does not live
//   forever.
//
// A practice test has no clock, so it keeps its answers with a 24 h expiry: a
// reload should not throw away ten answered questions, but the slot must not
// live forever either.
//
// Two rules keep stale or foreign sessions out of the way:
// - an expired session is dropped, never resumed;
// - a session owned by another tab that is still live is never overwritten,
//   so two tabs cannot silently clobber each other.

const KEY = 'ihf.exam.v1'
const TAB_KEY = 'ihf.exam.tab'
const VERSION = 1
export const SESSION_TTL_SECONDS = 24 * 60 * 60

const defaultStorage = () => {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

const randomId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36)

// Per-tab identity: sessionStorage survives a reload but not a new tab, so a
// second tab never claims to be the one that started an exam.
const currentTab = () => {
  try {
    const existing = window.sessionStorage.getItem(TAB_KEY)
    if (existing) return existing
    const id = randomId()
    window.sessionStorage.setItem(TAB_KEY, id)
    return id
  } catch {
    return null
  }
}

const isCustom = (value) => value?.config?.mode === 'custom'
const isPractice = (value) => value?.config?.mode === 'practice'

const isBaseSession = (value) =>
  !!value &&
  value.v === VERSION &&
  !!value.config &&
  Array.isArray(value.config.topics) &&
  Array.isArray(value.questionIds) &&
  value.questionIds.length > 0 &&
  Array.isArray(value.selected) &&
  value.selected.length === value.questionIds.length

const sanitizeSelected = (selected) =>
  selected.map((letters) => (Array.isArray(letters) ? letters.filter((letter) => typeof letter === 'string') : []))

const remainingFromDeadline = (deadline, now) => Math.max(0, Math.ceil((deadline - now) / 1000))

// A live session blocks a foreign tab from overwriting the slot.
const isLive = (value, now) => {
  if (!isBaseSession(value)) return false
  if (isCustom(value)) {
    return Number.isFinite(value.remaining) && value.remaining > 0 && Number.isFinite(value.expiresAt) && value.expiresAt > now
  }
  if (isPractice(value)) return Number.isFinite(value.expiresAt) && value.expiresAt > now
  return Number.isFinite(value.deadline) && value.deadline > now
}

const read = (storage) => {
  if (!storage) return null
  try {
    const raw = storage.getItem(KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed && parsed.v === VERSION ? parsed : null
  } catch {
    return null
  }
}

export const clear = (storage = defaultStorage()) => {
  if (!storage) return false
  try {
    storage.removeItem(KEY)
    return true
  } catch {
    return false
  }
}

export const save = (session, storage = defaultStorage(), context = {}) => {
  if (!storage) return false
  const tab = context.tab === undefined ? currentTab() : context.tab
  const now = context.now === undefined ? Date.now() : context.now

  // A live attempt from another tab keeps the slot; this attempt still runs, it
  // just is not the one that would be resumed.
  const stored = read(storage)
  if (stored && stored.tab && tab && stored.tab !== tab && isLive(stored, now)) return false

  try {
    storage.setItem(KEY, JSON.stringify({ v: VERSION, tab, ...session }))
    return true
  } catch {
    return false
  }
}

// Only a live session loads.
export const load = (storage = defaultStorage(), now = Date.now()) => {
  if (!storage) return null

  let parsed
  try {
    parsed = JSON.parse(storage.getItem(KEY) || 'null')
  } catch {
    clear(storage)
    return null
  }

  if (!parsed) return null
  if (!isBaseSession(parsed)) {
    clear(storage)
    return null
  }

  if (isCustom(parsed)) {
    let remaining = parsed.remaining
    let expiresAt = parsed.expiresAt

    // The first cut of custom tests stored an absolute deadline. Freeze what is
    // left of it and give it a fresh internal expiry.
    if (!Number.isFinite(remaining) || !Number.isFinite(expiresAt)) {
      if (!Number.isFinite(parsed.deadline) || parsed.deadline <= now) {
        clear(storage)
        return null
      }
      remaining = remainingFromDeadline(parsed.deadline, now)
      expiresAt = now + SESSION_TTL_SECONDS * 1000
    }

    const seconds = Number(parsed.config.seconds)
    if (Number.isFinite(seconds)) remaining = Math.min(remaining, seconds)

    if (!(remaining > 0) || !(expiresAt > now)) {
      clear(storage)
      return null
    }

    return {
      config: parsed.config,
      remaining,
      expiresAt,
      questionIds: parsed.questionIds,
      selected: sanitizeSelected(parsed.selected),
    }
  }

  // A practice test keeps its answers until the 24 h expiry; it has no clock
  // to check, so only the expiry decides whether it can still be resumed.
  if (isPractice(parsed)) {
    if (!Number.isFinite(parsed.expiresAt) || !(parsed.expiresAt > now)) {
      clear(storage)
      return null
    }

    return {
      config: parsed.config,
      expiresAt: parsed.expiresAt,
      questionIds: parsed.questionIds,
      selected: sanitizeSelected(parsed.selected),
    }
  }

  // An exam never pauses: once the absolute deadline passed it is gone.
  if (!Number.isFinite(parsed.deadline) || parsed.deadline <= now) {
    clear(storage)
    return null
  }

  return {
    config: parsed.config,
    deadline: parsed.deadline,
    questionIds: parsed.questionIds,
    selected: sanitizeSelected(parsed.selected),
  }
}
