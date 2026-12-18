import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, Timer } from 'claude-code'

import { notSavedReply, parseWeather, READ_FAILED, savedForNextReply, soundReply, USAGE } from './command.js'
import { applyCompaction, applyReading, describe, fillAfter, INITIAL, isMoment, MOMENT_MS, nameOf, normalize, overheadOf, readout } from './level.js'
import type { Weather } from './level.js'
import { inLine, newLine } from './line.js'
import { buildLook, glassFor, isHoldingAt, lookKey, SCENE } from './look.js'
import { buildScene } from './scene.js'

const PLUGIN = 'context-weather'
const SOUND_KEY = 'sound'

// Change the tag when the value's fields change: it declines what an earlier
// version stored, which outlives a reload.
const weather = atom({ plugin: 'context-weather', key: 'weather' } as const, INITIAL, { shape: 'weather-2' })

/**
 * What this loaded copy remembers between events; `register` starts it over.
 * `isReadFailureLogged`: an unreadable store was logged. `isSoundRefusalLogged`: a refused sound
 * was logged (every new look still tries the full theme once, but the refusal is logged once per
 * loaded copy, even if the sound is accepted later and refused again). `isSoundRefused`: the last
 * theme that wanted sound was sent without it. `release`: the timer that sends the theme again
 * when a holding clearing ends, so the lighter glass returns without waiting for the next
 * reading; a reload drops it, and the next reading still sends the right glass. `line`:
 * the theme line (hooks/line.ts): sends go out in order, and one that finishes late is sent again.
 */
const fresh = () => ({
  isReadFailureLogged: false,
  isSoundRefusalLogged: false,
  isSoundRefused: false,
  release: undefined as Timer | undefined,
  line: newLine(),
})

let copy = fresh()

/** A store that cannot be read costs the person the sound choice only: the default (on) applies. */
async function isSoundOn($: EngineInterface): Promise<boolean> {
  try {
    return (await $.store.get(SOUND_KEY)) !== 'off'
  } catch (error) {
    if (!copy.isReadFailureLogged) {
      copy.isReadFailureLogged = true
      $.ui.log(`context-weather: the sound choice could not be read, using the default: ${String(error)}`)
    }

    return true
  }
}

/**
 * Cancels the old release timer and, while a clearing holds the default glass,
 * schedules the re-sync that lets the lighter glass return when the moment ends.
 * When the level is itself at or above the glass limit, no lighter glass returns: no timer.
 */
function armRelease($: EngineInterface, w: Weather, now: number, isHolding: boolean): void {
  copy.release?.cancel()
  copy.release = undefined

  if (!isHolding || glassFor(w.level, false) === undefined) {
    return
  }

  copy.release = $.clock.after(Math.max(0, w.since + MOMENT_MS - now), () => {
    copy.release = undefined
    read($, weather)
      .then(cur => syncTheme($, cur, false))
      .catch(error => $.ui.log(`context-weather: the glass after the clearing was not sent: ${String(error)}`))
  })
}

/**
 * Sets the look's `full`; a build that refuses `sound` throws, so log it and set `quiet`
 * instead. Returns whether the sound part was applied, or undefined when the
 * theme was refused outright.
 */
async function setTheme($: EngineInterface, { full, quiet }: ReturnType<typeof buildLook>, wantsSound: boolean): Promise<boolean | undefined> {
  try {
    await $.theme.set(full)

    if (wantsSound) {
      copy.isSoundRefused = false
    }

    return wantsSound
  } catch (error) {
    if (!wantsSound) {
      $.ui.log(`context-weather: the theme was refused: ${String(error)}`)

      return undefined
    }

    if (!copy.isSoundRefusalLogged) {
      copy.isSoundRefusalLogged = true
      $.ui.log(`context-weather: this build refused the sound, setting the look without it: ${String(error)}`)
    }
  }

  try {
    await $.theme.set(quiet)
    copy.isSoundRefused = true

    return false
  } catch (again) {
    $.ui.log(`context-weather: the theme was refused: ${String(again)}`)

    return undefined
  }
}

/**
 * Sends the theme for the current weather in one $.theme.set, unless the look
 * (colour step, band, glass, sound choice) is the one already sent. A build
 * that refuses `sound` throws: log it and set the look again without sound.
 * Returns whether the sound part was applied, or undefined when the theme was refused outright.
 */
function syncTheme(
  $: EngineInterface,
  w: Weather,
  isForced: boolean,
  readAt?: number,
): Promise<boolean | undefined> {
  // Each send waits for the one before it and reads the weather again at its turn,
  // so the last send always carries the latest state.
  return inLine(
    copy.line,
    async () => sendTheme($, await read($, weather).catch(() => w), isForced, readAt),
    (ms, fn) => $.clock.after(ms, fn),
    () => $.ui.log('context-weather: a theme send did not finish; later sends go ahead without it'),
    // The earlier send finished after the wait gave up on it: it may have landed last, so send the latest again.
    () =>
      void syncTheme($, w, true).catch(error =>
        $.ui.log(`context-weather: the theme could not be sent again after a late send: ${String(error)}`),
      ),
  )
}

async function sendTheme(
  $: EngineInterface,
  w: Weather,
  isForced: boolean,
  readAt?: number,
): Promise<boolean | undefined> {
  const wantsSound = await isSoundOn($)
  // The caller's reading of the clock when it has one: one host round-trip per event.
  const now = readAt ?? (await $.clock.now())
  const isHolding = isHoldingAt(w, now)
  const key = lookKey(w.level, wantsSound, isHolding)

  armRelease($, w, now, isHolding)

  if (!isForced && w.look === key) {
    return wantsSound
  }

  const applied = await setTheme($, buildLook(w.level, wantsSound, isHolding), wantsSound)

  if (applied === undefined) {
    return undefined
  }

  try {
    await update($, weather, cur => ({ ...cur, look: key }))
  } catch (error) {
    // The theme went out: not recording it only means the next reading sends it again.
    $.ui.log(`context-weather: the look was sent but not recorded, it will be sent again on the next reading: ${String(error)}`)
  }

  return applied
}

/** One reading of `context.percent` (absent means no reading: clear sky). */
async function onReading($: EngineInterface, percent: number | undefined): Promise<void> {
  const now = await $.clock.now()
  const next = await update($, weather, w => applyReading(w, percent, now))

  await syncTheme($, next, false, now)
}

export const register: Register = on => {
  // Cancelling a timer left by an earlier register in this copy is new but harmless.
  copy.release?.cancel()
  copy = fresh()

  on('session.start', async ($, e, next) => {
    // Whatever fails here, the rest of the chain still starts.
    try {
      await $.command.register({
        name: 'weather',
        description: 'Show the context weather, or turn its sound on or off: /weather sound off',
      })
    } catch (error) {
      $.ui.log(`context-weather: /weather not registered: ${String(error)}`)
    }

    try {
      let percent: number | undefined

      try {
        percent = normalize((await $.session.usage()).context.percent)
      } catch (error) {
        $.ui.log(`context-weather: no first reading: ${String(error)}`)
      }

      // A new session starts at its first reading with nothing to settle from.
      const level = percent ?? 0
      const first = await update($, weather, () => ({
        ...INITIAL,
        level,
        prev: level,
        hasReading: percent !== undefined,
      }))
      await syncTheme($, first, true)
    } catch (error) {
      $.ui.log(`context-weather: the theme was not set at start: ${String(error)}`)
    }

    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    const result = await next(e)

    if (e.changed.includes('context')) {
      try {
        await onReading($, e.context.percent)
      } catch (error) {
        $.ui.log(`context-weather: reading failed: ${String(error)}`)
      }
    }

    return result
  })

  on('session.compact', async ($, e, next) => {
    const result = await next(e)

    // A subagent's compaction, a precompute and a skipped one change nothing here.
    if (e.agentId !== undefined || e.trigger === 'precompute' || result.skip !== undefined) {
      return result
    }

    try {
      let percent: number | undefined

      if (result.tokensAfter !== undefined) {
        // The kept messages plus what else sits in the window (system prompt, tools, memory, skills).
        try {
          const { window, breakdown } = (await $.session.usage({ breakdown: 'summary' })).context

          percent = fillAfter(result.tokensAfter + overheadOf(breakdown), window)
        } catch (error) {
          // The compaction still happened: keep the level and play the clearing, as when tokensAfter is absent.
          $.ui.log(`context-weather: the fill after the compaction could not be estimated: ${String(error)}`)
        }
      }

      const now = await $.clock.now()
      const after = await update($, weather, w => applyCompaction(w, percent, now))

      await syncTheme($, after, false, now)
    } catch (error) {
      $.ui.log(`context-weather: compaction not shown: ${String(error)}`)
    }

    return result
  })

  on('command.run', { command: 'weather' }, async ($, e) => {
    const command = parseWeather(e.args)

    if (command.kind === 'usage') {
      return { text: USAGE }
    }

    // An unreadable weather still gets a reply, but no theme is sent (a guessed sky could put a clear sky over a storm).
    let w: Weather | undefined

    try {
      w = await read($, weather)
    } catch (error) {
      $.ui.log(`context-weather: the weather could not be read for /weather: ${String(error)}`)
    }

    if (command.kind === 'status') {
      return { text: w ? describe(w, await isSoundOn($), copy.isSoundRefused) : READ_FAILED }
    }

    const { choice } = command

    try {
      await $.store.set(SOUND_KEY, choice)
    } catch (error) {
      $.ui.log(`context-weather: the sound choice was not saved: ${String(error)}`)

      return { text: notSavedReply(choice) }
    }

    let isApplied: boolean | undefined

    // With the weather unknown, send nothing: a guessed sky would be wrong. The next reading
    // sends the right sky with the new choice.
    if (w) {
      try {
        isApplied = await syncTheme($, w, true)
      } catch (error) {
        $.ui.log(`context-weather: the theme was not sent after the sound change: ${String(error)}`)
      }
    }

    let hasApp = true

    if (w && choice === 'on' && isApplied) {
      try {
        const surfaces = await $.session.surfaces()

        // An empty list says nothing is attached right now, not that only a terminal is: keep today's reply.
        // Mobile and VS Code count as an app too (Tony, 2026-12-18): only a terminal-only session gets the no-speaker reply.
        hasApp = surfaces.length === 0 || surfaces.some(s => s !== 'terminal')
      } catch {
        // Not knowing the surfaces keeps today's reply (hasApp stays true); nothing to log.
      }
    }

    return { text: w ? soundReply(choice, isApplied, hasApp) : savedForNextReply(choice) }
  })

  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    if (e.surface !== 'desktop' && e.surface !== 'mobile') {
      return next(e)
    }

    if (e.props.plugin !== PLUGIN || e.props.scene !== SCENE) {
      return next(e)
    }

    const { Svg } = $.ui.resolve(e)
    const w = await read($, weather)
    // Once the settle or clearing has played, draw the sky at rest, so a later redraw
    // (a resize, a remount, a mode switch) doesn't play it again. At rest nothing can play,
    // so the clock is read only when the answer can change what is drawn.
    const isPlaying = (w.prev !== w.level || w.isClearing) && isMoment(w, await $.clock.now())
    const alt = `The sky: ${w.hasReading ? nameOf(w.level) : 'clear'}`

    return (
      <Svg
        source={buildScene({
          level: w.level,
          prev: isPlaying ? w.prev : w.level,
          isClearing: isPlaying && w.isClearing,
          alt,
        })}
        alt={alt}
      />
    )
  })

  on('ui.render', { component: 'PromptHint' }, async ($, e, next) => {
    const w = await read($, weather)
    const text = readout(w)

    if (e.surface === 'terminal') {
      const own = (e.props.tail ?? '').trim()

      return next({ ...e, props: { ...e.props, tail: own ? `${own} · ${text}` : text } })
    }

    // Desktop and mobile don't draw `tail` yet (types: "no other surface draws it yet"),
    // so there the readout has to go into `hint` itself, which replaces the whole line.
    // Accepted trade-off (2026-12-12): where the app shows a footer label, a
    // rewritten hint hides its "selected text" hint.
    return next({ ...e, props: { ...e.props, hint: appHint(e.props, text) } })
  })
}

/**
 * The hint line on desktop and mobile, built from the app's own line and the readout.
 *
 * `props.hint` is the app's line as drawn (e.g. "esc to interrupt"), possibly empty;
 * `props.isDraft` is true while the message box holds typed text; `props.isWorking`
 * is true while a reply is running; `text` is the readout, e.g. "⛈ 87% context".
 */
function appHint(props: { hint: string; isDraft: boolean; isWorking: boolean }, text: string): string {
  // The types promise a string; guard anyway, since a throw here drops the whole line.
  const own = (props.hint ?? '').trim()

  if (!own) {
    return text
  }

  // While a reply runs, the app's "esc to interrupt" matters most, so it leads; otherwise
  // the weather leads, so a narrow row cuts the app's tips rather than the readout.
  return props.isWorking ? `${own} · ${text}` : `${text} · ${own}`
}
