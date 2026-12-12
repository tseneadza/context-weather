// The whole theme for a level and a sound choice, sent in one $.theme.set.

import type { ThemeSetArgs } from 'claude-code'

import { bandOf } from './level.js'
import { colorsOfStep, stepOf } from './palette.js'
import { soundFor } from './sound.js'

/** The name of the one backdrop scene, read back as `e.props.scene`. */
export const SCENE = 'sky'

/**
 * Key of what a theme set would hold: colour step, weather band (ambience and
 * cues) and the sound choice. The scene is not in it: the backdrop hook redraws
 * the sky from `$.state` on every reading, with no new theme.
 */
export const lookKey = (level: number, isSoundOn: boolean): string =>
  `${stepOf(level)}:${bandOf(level)}:${isSoundOn ? 'sound' : 'quiet'}`

/** The theme with sound, and the same look without it. */
export function buildLook(level: number, isSoundOn: boolean): { full: ThemeSetArgs; quiet: ThemeSetArgs } {
  const quiet: ThemeSetArgs = {
    colors: colorsOfStep(stepOf(level)).theme,
    backdrop: { scene: SCENE },
  }

  return { quiet, full: isSoundOn ? { ...quiet, sound: soundFor(level) } : quiet }
}
