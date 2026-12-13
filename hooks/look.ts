// The whole theme for a level and a sound choice, sent in one $.theme.set.

import type { ThemeBackdropGlass, ThemeSetArgs } from 'claude-code'

import { bandOf, isMoment } from './level.js'
import type { Weather } from './level.js'
import { colorsOfStep, stepOf } from './palette.js'
import { soundFor } from './sound.js'

/** The name of the one backdrop scene, read back as `e.props.scene`. */
export const SCENE = 'sky'

/**
 * The lighter glass for clear and cloudy skies (mockup v3, approved 2026-12-13).
 * Desktop's default (absent) is the panel colour at 60% with a 16pt blur, which in
 * dark mode is near-black and hides most of the night sky.
 */
export const LIGHT_GLASS: ThemeBackdropGlass = { opacity: 0.45, blur: 10 }

/** The level from which the app's default glass returns (rain and storm). */
export const GLASS_LIMIT = 55

/**
 * Whether the app's default glass holds at `now` (AC14): while a clearing from rain
 * or storm plays, the storm is still fading behind the text. A clearing that starts
 * under the glass limit has no storm to fade, so its glass does not change.
 */
export const isHoldingAt = (w: Pick<Weather, 'isClearing' | 'prev' | 'since'>, now: number): boolean =>
  w.isClearing && w.prev >= GLASS_LIMIT && isMoment(w, now)

/**
 * The glass Desktop frosts its panels with over the sky: `LIGHT_GLASS`, or
 * `undefined` for the app's default glass. `isHolding` is true while the clearing
 * moment after a compaction plays, when the storm sky is still fading out.
 */
export function glassFor(level: number, isHolding: boolean): ThemeBackdropGlass | undefined {
  // The clearing moment keeps the app's default glass until the storm has faded (AC14).
  if (isHolding) return undefined
  // Clear and cloudy skies get the lighter glass; rain and storm (55+) the default (AC13).
  return level < GLASS_LIMIT ? LIGHT_GLASS : undefined
}

/**
 * Key of what a theme set would hold: colour step, weather band (ambience and
 * cues), the sound choice and the glass. The scene is not in it: the backdrop hook
 * redraws the sky from `$.state` on every reading, with no new theme.
 */
export const lookKey = (level: number, isSoundOn: boolean, isHolding = false): string =>
  `${stepOf(level)}:${bandOf(level)}:${isSoundOn ? 'sound' : 'quiet'}:${glassFor(level, isHolding) === undefined ? 'glass' : 'thin'}`

/** The theme with sound, and the same look without it. */
export function buildLook(
  level: number,
  isSoundOn: boolean,
  isHolding = false,
): { full: ThemeSetArgs; quiet: ThemeSetArgs } {
  const glass = glassFor(level, isHolding)
  const quiet: ThemeSetArgs = {
    colors: colorsOfStep(stepOf(level)).theme,
    backdrop: glass === undefined ? { scene: SCENE } : { scene: SCENE, glass },
  }

  return { quiet, full: isSoundOn ? { ...quiet, sound: soundFor(level) } : quiet }
}
