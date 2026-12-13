// Theme sound: four ambience presets that change only at band edges (so an
// unchanged ambience keeps playing), and cues that follow the weather. Kept
// quiet: it plays for hours beside someone's work. The mod cannot trigger a cue.

import type { ThemeCue, ThemeSound } from 'claude-code'

import { bandOf, type Band } from './level.js'

// Calm wind: a low, slow breath.
const CALM = {
  layers: [
    {
      wave: 'pink',
      drone: true,
      gain: 0.07,
      filter: { type: 'lowpass', hz: 450, to: 700 },
      tremolo: { hz: 0.12, depth: 0.5 },
    },
  ],
} as const

// Wind: a little more air and a second, deeper gust layer.
const WIND = {
  layers: [
    {
      wave: 'pink',
      drone: true,
      gain: 0.09,
      filter: { type: 'lowpass', hz: 600, to: 1100 },
      tremolo: { hz: 0.18, depth: 0.6 },
    },
    {
      wave: 'brown',
      drone: true,
      gain: 0.06,
      pan: -0.2,
      tremolo: { hz: 0.09, depth: 0.5 },
    },
  ],
} as const

// Rain: a soft hiss, sparse ticks and a low wind under it.
const RAIN = {
  layers: [
    {
      wave: 'white',
      drone: true,
      gain: 0.035,
      filter: { type: 'bandpass', hz: 3800 },
    },
    {
      wave: 'crackle',
      scatter: 6,
      gain: 0.06,
      attack: 0.002,
      release: 0.05,
      filter: { type: 'highpass', hz: 1500 },
    },
    {
      wave: 'brown',
      drone: true,
      gain: 0.05,
      tremolo: { hz: 0.1, depth: 0.5 },
    },
  ],
} as const

// Storm: the rain, a touch fuller, with a distant roll of thunder about every 16 s.
const STORM = {
  layers: [
    {
      wave: 'white',
      drone: true,
      gain: 0.045,
      filter: { type: 'bandpass', hz: 3400 },
    },
    {
      wave: 'crackle',
      scatter: 8,
      gain: 0.07,
      attack: 0.002,
      release: 0.05,
      filter: { type: 'highpass', hz: 1500 },
    },
    {
      wave: 'brown',
      drone: true,
      gain: 0.07,
      tremolo: { hz: 0.14, depth: 0.6 },
    },
    {
      wave: 'brown',
      scatter: 0.06,
      gain: 0.22,
      attack: 0.4,
      release: 3.5,
      filter: { type: 'lowpass', hz: 160 },
    },
  ],
} as const

const AMBIENCE = { clear: CALM, clouds: WIND, rain: RAIN, storm: STORM } as const

const TICK: ThemeCue = {
  layers: [{ wave: 'triangle', notes: ['C7'], gain: 0.1, attack: 0.002, release: 0.05 }],
}

const DROP: ThemeCue = {
  layers: [
    {
      wave: 'sine',
      notes: ['E6'],
      gain: 0.12,
      attack: 0.003,
      release: 0.25,
      glide: -5,
      filter: { type: 'lowpass', hz: 3200 },
    },
  ],
  reverb: 0.15,
}

const THUNDER: ThemeCue = {
  layers: [
    {
      wave: 'brown',
      gain: 0.28,
      attack: 0.08,
      release: 1.8,
      filter: { type: 'lowpass', hz: 220 },
    },
  ],
}

const SOFT_DONE: ThemeCue = {
  layers: [{ wave: 'sine', notes: ['G4', 'C5'], step: 0.12, gain: 0.09, attack: 0.01, release: 0.5 }],
}

const CHIME: ThemeCue = {
  layers: [
    {
      wave: 'bell',
      notes: ['C5', 'E5', 'G5', 'C6'],
      step: 0.12,
      gain: 0.1,
      attack: 0.005,
      release: 1.2,
    },
  ],
  reverb: 0.2,
}

// Typed by band, so a band added to `Band` without a preset is a type error.
const PRESET: Record<Band, number> = { clear: 0, clouds: 1, rain: 2, storm: 3 }

/** The ambience preset for a level's band, 0 (calm wind) to 3 (storm). */
export const presetOf = (level: number): number => PRESET[bandOf(level)]

/** Everything the theme's `sound` holds at a level: ambience plus cues that follow the weather. */
export function soundFor(level: number): ThemeSound {
  const band: Band = bandOf(level)
  const isRaining = band === 'rain' || band === 'storm'

  return {
    ambience: AMBIENCE[band],
    cues: {
      send: isRaining ? DROP : TICK,
      done: band === 'storm' ? THUNDER : SOFT_DONE,
      compact: CHIME,
    },
  }
}
