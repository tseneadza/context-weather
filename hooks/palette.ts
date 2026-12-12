// App colours: ten steps from a warm bright sky to a cool grey storm, in light
// and dark mode, all through makeColors so Desktop accepts the theme.

import type { ThemeColors } from 'claude-code'

import { contrast, mix } from './color.js'
import { makeColors } from './make-colors.js'

export const STEPS = 10

type Pair = readonly [string, string]

// [warm end (clear sky), cool end (storm)]. Day = light mode, night = dark mode.
const DAY: Record<string, Pair> = {
  s0: ['#f3e6c8', '#d9dee4'],
  s1: ['#fbf3df', '#e9edf1'],
  t1: ['#2a2118', '#1a2027'],
  t2: ['#4a4033', '#343c46'],
  ac: ['#b35a14', '#4a6f93'],
}

const NIGHT: Record<string, Pair> = {
  s0: ['#1f1710', '#12171d'],
  s1: ['#2a2017', '#1a2028'],
  s2: ['#3a2a1b', '#243040'],
  t1: ['#f3e9d6', '#e8edf3'],
  t2: ['#d8cdb8', '#cbd3dd'],
  ac: ['#e0903f', '#7ea6cc'],
}

/** The step (0..9) a level falls in. */
export const stepOf = (level: number): number =>
  Math.min(STEPS - 1, Math.max(0, Math.round((level / 100) * (STEPS - 1))))

const at = (table: Record<string, Pair>, key: string, t: number): string => {
  const pair = table[key]

  return pair === undefined ? '#808080' : mix(pair[0], pair[1], t)
}

export type StepColors = { theme: ThemeColors; problems: string[] }

const cache = new Map<number, StepColors>()

/** The colours of one step: `theme` for `$.theme.set`, and makeColors' problem lines. */
export function colorsOfStep(step: number): StepColors {
  const s = Math.min(STEPS - 1, Math.max(0, Math.round(step)))
  const cached = cache.get(s)

  if (cached !== undefined) {
    return cached
  }

  const t = s / (STEPS - 1)
  const dayS0 = at(DAY, 's0', t)
  const dayS1 = at(DAY, 's1', t)
  const dayT2 = at(DAY, 't2', t)
  const nightS0 = at(NIGHT, 's0', t)
  const nightT2 = at(NIGHT, 't2', t)
  const out = makeColors({
    label: `Context Weather ${s}`,
    roles: {
      accent: at(DAY, 'ac', t),
      danger: '#b3392f',
      success: '#4e7d3a',
      warning: '#a86f14',
      pro: '#6d4f94',
    },
    light: {
      gray: {
        anchors: {
          'surface-0': dayS0,
          'surface-1': dayS1,
          'surface-2': mix(dayS1, '#ffffff', 0.45),
          'text-primary': at(DAY, 't1', t),
          'text-secondary': dayT2,
          'text-muted': mix(dayT2, dayS0, 0.25),
        },
      },
    },
    dark: {
      roles: { accent: at(NIGHT, 'ac', t) },
      gray: {
        anchors: {
          'surface-0': nightS0,
          'surface-1': at(NIGHT, 's1', t),
          'surface-2': at(NIGHT, 's2', t),
          'surface-3': at(NIGHT, 's2', t),
          'text-primary': at(NIGHT, 't1', t),
          'text-secondary': nightT2,
          'text-muted': mix(nightT2, nightS0, 0.25),
        },
      },
    },
  })

  cache.set(s, out)

  return out
}

/** Lowest primary-text contrast over the three surfaces of a step, per mode. */
export function textContrast(step: number): { light: number; dark: number } {
  const t = Math.min(STEPS - 1, Math.max(0, step)) / (STEPS - 1)
  const day = ['s0', 's1'].map(k => contrast(at(DAY, 't1', t), at(DAY, k, t)))
  const night = ['s0', 's1', 's2'].map(k => contrast(at(NIGHT, 't1', t), at(NIGHT, k, t)))

  return { light: Math.min(...day), dark: Math.min(...night) }
}
