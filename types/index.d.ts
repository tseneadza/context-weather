// The PluginState contract of the Context Weather mod: every $.state value it
// keeps, under the mod's own name. Self-contained: no imports. Mirrors `Weather` in
// hooks/level.ts: change both together, and bump the atom's shape tag.

export type ContextWeatherState = {
  /** Level the scene shows now, a whole percent 0..100 (0 with no reading). */
  level: number
  /** Level the scene settles from; equal to `level` when nothing is settling. */
  prev: number
  /** False until the first reading of `context.percent`; the sky is clear then. */
  hasReading: boolean
  /** True while the one-shot clearing moment is part of the scene markup. */
  isClearing: boolean
  /** Key of the theme last sent with $.theme.set (step, band, sound choice, glass hold). */
  look: string
  /** When the settle or clearing began, in $.clock.now() ms; 0 before any. */
  since: number
}

declare module 'claude-code' {
  interface PluginState {
    'context-weather': { weather: Shaped<ContextWeatherState> }
  }
}
