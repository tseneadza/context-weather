// The context level: bands, icons, readout copy and the rules that turn a
// stream of readings into the weather state. Pure, so it is unit tested.

export type Band = 'clear' | 'clouds' | 'rain' | 'storm'

/** What the mod remembers, held in `$.state` (see types/index.d.ts). */
export type Weather = {
  /** Level the scene shows now, whole percent 0..100. */
  level: number
  /** Level the scene settles from; equal to `level` when nothing is settling. */
  prev: number
  /** False until the first reading. The sky is clear then. */
  hasReading: boolean
  /** True while the clearing moment is in the markup. */
  isClearing: boolean
  /** Key of the theme last sent, so an unchanged look is not sent again. */
  look: string
  /** When the settle or clearing began, in `$.clock.now()` ms; 0 before any. */
  since: number
}

export const INITIAL: Weather = {
  level: 0,
  prev: 0,
  hasReading: false,
  isClearing: false,
  look: '',
  since: 0,
}

/**
 * How long a settle or clearing stays in the markup, in ms: the longest one-shot
 * animation (the rainbow, 2 s delay + 8 s) with room to spare. After it the scene
 * is drawn at rest, so a redraw (a resize, a remount) doesn't replay it.
 */
export const MOMENT_MS = 12_000

/** Whether the settle or clearing that began at `w.since` is still playing at `now`. */
export const isMoment = (w: Pick<Weather, 'since'>, now: number): boolean => now - w.since < MOMENT_MS

/** A fall of this many points between readings counts as a clearing (/clear). */
export const CLEAR_DROP = 20

/** A whole percent 0..100, or undefined when the reading is absent or unusable. */
export function normalize(percent: number | undefined | null): number | undefined {
  if (typeof percent !== 'number' || !Number.isFinite(percent)) {
    return undefined
  }

  return Math.min(100, Math.max(0, Math.round(percent)))
}

/**
 * The fill percent after a compaction: `tokensAfter` over the context window, or
 * undefined when either is unknown or the window is not a finite number above 0.
 * Not rounded or clamped: `applyCompaction` normalizes.
 */
export function fillAfter(tokensAfter: number | undefined, window: number | undefined): number | undefined {
  if (tokensAfter === undefined || window === undefined || !Number.isFinite(window) || window <= 0) {
    return undefined
  }

  return (tokensAfter / window) * 100
}

/**
 * The tokens the window holds besides the messages: every `used` row of a context
 * breakdown except `messages` (the system prompt, tool schemas, memory files, skills).
 * Free, buffer and deferred rows are not in the window. A missing breakdown or a row
 * with a non-finite or negative count adds nothing. A `used` row with no id gives 0 for
 * the whole breakdown: a remote engine can send rows without ids, and then the messages
 * row cannot be told apart (counting it would add the conversation on top of `tokensAfter`).
 */
export function overheadOf(breakdown: unknown): number {
  const rows = (breakdown as { categories?: unknown } | null | undefined)?.categories

  if (!Array.isArray(rows)) {
    return 0
  }

  let total = 0

  for (const row of rows as { id?: unknown; kind?: unknown; tokens?: unknown }[]) {
    if (row?.kind === 'used' && typeof row.id !== 'string') {
      return 0
    }

    if (row?.kind === 'used' && row.id !== 'messages' && typeof row.tokens === 'number' && Number.isFinite(row.tokens) && row.tokens > 0) {
      total += row.tokens
    }
  }

  return total
}

export function bandOf(level: number): Band {
  if (level < 30) {
    return 'clear'
  }

  if (level < 55) {
    return 'clouds'
  }

  return level < 85 ? 'rain' : 'storm'
}

const ICONS: Record<Band, string> = { clear: '☀', clouds: '⛅', rain: '🌧', storm: '⛈' }
const NAMES: Record<Band, string> = {
  clear: 'clear',
  clouds: 'clouds building',
  rain: 'rain',
  storm: 'thunderstorm',
}

export const iconOf = (level: number): string => ICONS[bandOf(level)]
export const nameOf = (level: number): string => NAMES[bandOf(level)]

/** The prompt hint tail: `⛈ 87% context`, or `☀ no reading yet`. */
export function readout(w: Pick<Weather, 'level' | 'hasReading'>): string {
  return w.hasReading ? `${iconOf(w.level)} ${w.level}% context` : '☀ no reading yet'
}

/** The `/weather` reply. */
export function describe(w: Pick<Weather, 'level' | 'hasReading'>, isSoundOn: boolean, isSoundRefused = false): string {
  const on = isSoundRefused ? 'Sound is on, but this build did not take it, so the theme stays silent.' : 'Sound is on.'
  const sound = isSoundOn ? on : 'Sound is off.'

  return w.hasReading
    ? `Context ${w.level}%, ${nameOf(w.level)}. ${sound}`
    : `No context reading yet, so the sky is clear. ${sound}`
}

/**
 * A new reading folded into the weather at `now` ms.
 *
 * An absent `percent` changes nothing: the engine leaves it out until the first
 * response of a live window (a fresh session, or one just compacted or cleared),
 * so the sky keeps the last level, or the compaction's estimate, until a real
 * reading lands. A fall of 20+ points (a /clear, or a compaction the event
 * missed) starts the clearing moment. A reading that lands while a clearing still
 * plays corrects the level without cutting the clearing short.
 */
export function applyReading(w: Weather, percent: number | undefined | null, now = 0): Weather {
  const level = normalize(percent)

  if (level === undefined) return w
  if (level === w.level && w.hasReading) return w

  if (w.isClearing && isMoment(w, now)) {
    return { ...w, level, hasReading: true }
  }

  const isDrop = w.hasReading && w.level - level >= CLEAR_DROP

  return { ...w, level, prev: w.level, hasReading: true, isClearing: isDrop, since: now }
}

/**
 * The compaction itself: whatever the new fill is, the clearing moment plays.
 * `percent` is the fill afterwards when it is known, else the level stays and
 * the next reading corrects it.
 */
export function applyCompaction(w: Weather, percent: number | undefined | null, now = 0): Weather {
  const next = normalize(percent)
  const hasReading = next !== undefined || w.hasReading
  const level = next ?? w.level

  return { ...w, level, prev: w.level, hasReading, isClearing: true, since: now }
}
