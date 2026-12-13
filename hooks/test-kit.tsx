// Shared test helpers for acceptance.test.tsx and adversarial.test.tsx.
// Not a test file and not a hook module (hooks.json lists register.tsx only).

import { mock } from 'claude-code/testing'
import type { On } from 'claude-code'
import type { SessionCompactInput, SessionMeasureInput, ThemeSetArgs } from 'claude-code'

import { buildScene } from './scene.js'

export const BACKDROP = {
  plugin: 'context-weather',
  component: 'Backdrop',
  requestId: 'sky',
  props: { scene: 'sky', plugin: 'context-weather', glass: false },
} as const

export const START = { cwd: '/', surface: 'desktop', isInteractive: true } as const

export const COMPACT: SessionCompactInput = { trigger: 'manual', messages: [{ role: 'user', text: 'hi', toolUses: [] }] }

export const scene = (level: number, prev = level, isClearing = false): string =>
  buildScene({ level, prev, isClearing, alt: 'The sky' })

export const hintProps = (p: { hint?: string; isDraft?: boolean; isWorking?: boolean; tail?: string }) =>
  ({
    plugin: 'context-weather',
    component: 'PromptHint',
    requestId: 'hint',
    props: { isDraft: false, isWorking: false, hint: 'Enter to send', ...p },
  }) as const

export const run = (args: string) =>
  ({
    command: 'weather',
    args,
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 80 },
  }) as const

export const usage = (percent?: number, window = 200000) => ({
  startedAt: 0,
  context: { window, ...(percent === undefined ? {} : { percent }) },
  rateLimits: [],
})

export const measure = (percent?: number, changed: SessionMeasureInput['changed'] = ['context']): SessionMeasureInput => ({
  context: { window: 200000, ...(percent === undefined ? {} : { percent }) },
  rateLimits: [],
  changed,
})

export type Rig = {
  sets: ThemeSetArgs[]
  /** With `themeDelay`: the themes in the order their `theme.set` finished. */
  applied: ThemeSetArgs[]
  logs: string[]
  /** What `$.clock.now()` answers, in ms. */
  now?: number
  /** How many times the plugin asked `$.clock.now()`. */
  clockReads: number
  /** Moves the clock on by `ms`. */
  advance?: (ms: number) => void
  /** Set true to make the weather state write fail when it only records a new `look`. */
  isLookWriteFailing?: boolean
  /** Set true to make `$.clock.now()` fail (the hook denies it) while the test says so. */
  isClockFailing?: boolean
  /** Set true to make reading the weather state fail while the test says so. */
  isStateReadFailing?: boolean
  /** Set to N to let the next N weather state reads work, then fail every one after (a test sets it, then reads). */
  stateReadsLeft?: number
  /** With `timers: true`: every `$.clock.after` the plugin asked for, oldest first. */
  timers: { ms: number; isFired: boolean }[]
  /**
   * With `timers: true`: resolves timer `i`'s dispatch (default the newest), so the
   * plugin's callback runs, and waits for that callback's work to settle.
   */
  fire: (i?: number) => Promise<void>
}

type RigOptions = {
  /** What `$.session.usage()` answers at session start. */
  percent?: number
  window?: number
  store?: Record<string, unknown>
  /** Throw from theme.set when this says so. */
  themeFails?: (e: ThemeSetArgs) => boolean
  /** What the engine's compaction answers. */
  compact?: unknown
  /** What `$.session.usage()` answers instead of the usual shape. */
  usageValue?: unknown
  /** The rows of a `breakdown` the usage answer carries (`{ id, tokens, kind }`). */
  breakdown?: unknown[]
  /** `$.session.usage()` throws. */
  usageThrows?: boolean
  /** `$.session.usage()` throws from this call on (1 = the second call). */
  usageFailsAfter?: number
  /** `$.store.get` throws. */
  storeThrows?: boolean
  /** `$.store.set` throws (reads still work). */
  storeSetThrows?: boolean
  /** Hold `theme.set` call `n` (0 = the first) for this many ms before it answers; Infinity never answers. */
  themeDelay?: (n: number) => number
  /** What theme.set throws (default an Error). */
  themeThrows?: unknown
  /**
   * Hold every `clock.after` dispatch until the test calls `r.fire(i)`, and record
   * its `ms`. Off by default: with no handler the engine's own clock answers.
   */
  timers?: boolean
  /** What `$.session.surfaces()` answers; unset leaves the engine's own answer. */
  surfaces?: readonly string[]
  /** `$.command.register` is refused (the hook denies it). */
  registerFails?: boolean
}

/** Registers the engine's side: store, usage, theme.set, measure, compact, and a plain ui.render. */
export function rig(on: On, o: RigOptions = {}): Rig {
  const r: Rig = { sets: [], applied: [], logs: [], clockReads: 0, timers: [], fire: async () => {} }
  const releases: (() => void)[] = []

  if (o.timers) {
    on('clock.after', async (_, e) => {
      const timer = { ms: e.ms, isFired: false }

      r.timers.push(timer)
      await new Promise<void>(resolve => {
        releases.push(() => {
          timer.isFired = true
          resolve()
        })
      })

      return { value: undefined }
    })
    r.fire = async (i = r.timers.length - 1) => {
      releases[i]?.()
      // The callback runs after the dispatch resolves: let its reads and sends settle.
      const wait = (globalThis as unknown as { setTimeout: (f: () => void, ms: number) => void }).setTimeout

      await new Promise<void>(resolve => wait(resolve, 50))
    }
  }

  if (o.storeThrows) {
    on('store.get', () => {
      throw new Error('store is down')
    })
  } else if (o.storeSetThrows) {
    mock.store(((name: string, h: never) => (name === 'store.set' ? undefined : (on as any)(name, h))) as unknown as On, o.store)
    on('store.set', () => {
      throw new Error('store is read-only')
    })
  } else {
    mock.store(on, o.store)
  }
  // A write that changes only `look` (the record that a theme was sent) fails while the test says so.
  on('state.set', { plugin: 'context-weather', key: 'weather' } as never, ((_: unknown, e: any, next: any) => {
    if (r.isLookWriteFailing && e.previous && e.value?.value?.look !== e.previous?.value?.look) {
      return { deny: 'state is read-only' }
    }

    return next(e)
  }) as never)
  on('state.get', { plugin: 'context-weather', key: 'weather' } as never, ((_: unknown, e: any, next: any) =>
    r.isStateReadFailing || (r.stateReadsLeft !== undefined && r.stateReadsLeft-- <= 0)
      ? { deny: 'state is unreadable' }
      : next(e)) as never)
  on('command.register', () => (o.registerFails ? { deny: 'commands are closed' } : { value: { command: 'weather' } }) as never)
  // The engine's clock, held still unless a test moves it with `r.advance(ms)`.
  r.now = 1_000_000
  r.advance = (ms: number) => {
    r.now = (r.now ?? 0) + ms
  }
  on('clock.now', () => {
    r.clockReads++

    if (r.isClockFailing) {
      return { deny: 'the clock is down' } as never
    }

    return { value: r.now ?? 0 }
  })
  let usageCalls = 0

  on('session.usage', () => {
    usageCalls++

    if (o.usageThrows || (o.usageFailsAfter !== undefined && usageCalls > o.usageFailsAfter)) {
      throw new Error('usage is down')
    }

    const base = usage(o.percent, o.window)
    const value = o.breakdown === undefined ? base : { ...base, context: { ...base.context, breakdown: { categories: o.breakdown } } }

    return { value: (o.usageValue ?? value) as never }
  })
  let themeCalls = 0

  on('theme.set', async (_, e) => {
    r.sets.push(e)

    const wait = o.themeDelay?.(themeCalls++) ?? 0

    if (wait === Infinity) {
      await new Promise<void>(() => {})
    }

    if (wait > 0) {
      const later = (globalThis as unknown as { setTimeout: (f: () => void, ms: number) => void }).setTimeout

      await new Promise<void>(resolve => later(resolve, wait))
    }

    r.applied.push(e)

    if (o.themeFails?.(e)) {
      throw o.themeThrows ?? new Error('this build refuses it')
    }

    return { value: { isDrawn: true, requestId: 'r' } }
  })
  if (o.surfaces) {
    on('session.surfaces', () => ({ value: o.surfaces as never }))
  }

  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('session.compact', () => (o.compact ?? { messages: [{ role: 'user', text: 'summary', toolUses: [] }], tokensAfter: 30000 }) as never)
  on('ui.log', (_, e) => {
    r.logs.push(e.text)

    return { value: undefined }
  })
  // The engine's own drawing under the mod: it shows what a hook handed it.
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    const p = e.props as { hint?: string; tail?: string }

    if (e.component === 'PromptHint') {
      return <Text>{`hint=[${p.hint ?? ''}] tail=[${p.tail ?? ''}]`}</Text>
    }

    return <Text>engine</Text>
  })

  return r
}

// ---- parsing a scene document -------------------------------------------------

/** All `opacity` attribute values of the elements whose class list holds `cls`. */
export function elementsWith(svg: string, cls: string): string[] {
  return (svg.match(/<[a-z]+ [^>]*>/g) ?? []).filter(tag => {
    const m = /class="([^"]*)"/.exec(tag)

    return m !== null && (m[1] ?? '').split(/\s+/).includes(cls)
  })
}

export const opacityOf = (tag: string): number | undefined => {
  const m = / opacity="([^"]*)"/.exec(tag)

  return m === null ? undefined : Number(m[1])
}

/** The day half of a scene document (`class="dy"` group), without the night half. */
export function dayHalf(svg: string): string {
  const a = svg.indexOf('<g class="dy">')
  const b = svg.indexOf('<g class="ni">')

  return svg.slice(a, b)
}

export function nightHalf(svg: string): string {
  return svg.slice(svg.indexOf('<g class="ni">'))
}

export type Frames = { at: number; opacity: number }[]

/** `@keyframes` blocks of the scene's CSS as ordered opacity frames (percent 0..100). */
export function keyframes(svg: string): Record<string, Frames> {
  const css = /<style>([\s\S]*?)<\/style>/.exec(svg)?.[1] ?? ''
  const out: Record<string, Frames> = {}

  for (const m of css.matchAll(/@keyframes ([\w-]+)\{((?:[^{}]|\{[^{}]*\})*)\}/g)) {
    const frames: Frames = []

    for (const f of (m[2] ?? '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const op = /opacity:([\d.]+)/.exec(f[2] ?? '')

      if (op === null) {
        continue
      }

      for (const sel of (f[1] ?? '').split(',')) {
        const s = sel.trim()
        const at = s === 'from' ? 0 : s === 'to' ? 100 : parseFloat(s)

        frames.push({ at, opacity: Number(op[1]) })
      }
    }

    out[m[1] ?? ''] = frames.sort((x, y) => x.at - y.at)
  }

  return out
}

/** Local maxima of an opacity sequence that stand at least `dip` above a neighbour valley. */
export function pulses(frames: Frames, dip = 0.05): number {
  // Include the wrap: a loop runs from its last frame back to its first.
  const v = frames.map(f => f.opacity)
  let count = 0
  let valley = v[0] ?? 0
  let peak = valley
  let rising = false

  for (const x of v.slice(1)) {
    if (x > peak && (rising || x - valley >= dip)) {
      peak = x
      rising = true
    } else if (rising && peak - x >= dip) {
      count++
      rising = false
      valley = x
      peak = x
    } else if (!rising && x < valley) {
      valley = x
      peak = x
    }
  }

  return rising ? count + 1 : count
}

/** The props of a drawn element that is not an engine reference. */
export const propsOf = <T = { source: string; alt: string }>(el: unknown): T => (el as { props: T }).props
