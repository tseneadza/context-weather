import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, Timer } from 'claude-code'

import { applyCompaction, applyReading, describe, INITIAL, isMoment, MOMENT_MS, nameOf, normalize, readout } from './level.js'
import type { Weather } from './level.js'
import { buildLook, GLASS_LIMIT, lookKey, SCENE } from './look.js'
import { buildScene } from './scene.js'

const PLUGIN = 'context-weather'
const SOUND_KEY = 'sound'

// Change the tag when the value's fields change: it declines what an earlier
// version stored, which outlives a reload.
const weather = atom({ plugin: 'context-weather', key: 'weather' } as const, INITIAL, { shape: 'weather-2' })

/** Sound is on unless the person turned it off; the choice outlives sessions. */
const isSoundOn = async ($: EngineInterface): Promise<boolean> => (await $.store.get(SOUND_KEY)) !== 'off'

/**
 * The timer that sends the theme again when a holding clearing ends, so the
 * lighter glass returns without waiting for the next reading. A module value: a
 * reload drops it, and the next reading still sends the right glass.
 */
let release: Timer | undefined

/**
 * Sends the theme for the current weather in one $.theme.set, unless the look
 * (colour step, band, sound choice) is the one already sent. A build that
 * refuses `sound` throws: log it and set the look again without sound.
 * Returns whether the sound part was applied.
 */
async function syncTheme($: EngineInterface, w: Weather, isForced: boolean): Promise<boolean> {
  const wantsSound = await isSoundOn($)
  const now = await $.clock.now()
  // While a clearing from rain or storm plays, the app's default glass holds (AC14):
  // the storm is still fading behind the text. A clearing that starts under the
  // glass limit has no storm to fade, so its glass does not change.
  const isHolding = w.isClearing && w.prev >= GLASS_LIMIT && isMoment(w, now)
  const key = lookKey(w.level, wantsSound, isHolding)

  release?.cancel()
  release = undefined

  if (isHolding) {
    release = $.clock.after(Math.max(0, w.since + MOMENT_MS - now), () => {
      release = undefined
      read($, weather)
        .then(cur => syncTheme($, cur, false))
        .catch(error => $.ui.log(`context-weather: the glass after the clearing was not sent: ${String(error)}`))
    })
  }

  if (!isForced && w.look === key) {
    return wantsSound
  }

  const { full, quiet } = buildLook(w.level, wantsSound, isHolding)
  let isSoundApplied = wantsSound

  try {
    await $.theme.set(full)
  } catch (error) {
    if (!wantsSound) {
      $.ui.log(`context-weather: the theme was refused: ${String(error)}`)

      return false
    }

    $.ui.log(`context-weather: this build refused the sound, setting the look without it: ${String(error)}`)
    isSoundApplied = false

    try {
      await $.theme.set(quiet)
    } catch (again) {
      $.ui.log(`context-weather: the theme was refused: ${String(again)}`)

      return false
    }
  }

  await update($, weather, cur => ({ ...cur, look: key }))

  return isSoundApplied
}

/** One reading of `context.percent` (absent means no reading: clear sky). */
async function onReading($: EngineInterface, percent: number | undefined): Promise<void> {
  const now = await $.clock.now()
  const next = await update($, weather, w => applyReading(w, percent, now))

  await syncTheme($, next, false)
}

export const register: Register = on => {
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
        const { window } = (await $.session.usage()).context

        percent = window > 0 ? (result.tokensAfter / window) * 100 : undefined
      }

      const now = await $.clock.now()
      const after = await update($, weather, w => applyCompaction(w, percent, now))

      await syncTheme($, after, false)
    } catch (error) {
      $.ui.log(`context-weather: compaction not shown: ${String(error)}`)
    }

    return result
  })

  on('command.run', { command: 'weather' }, async ($, e) => {
    const w = await read($, weather)
    const words = e.args.trim().toLowerCase().split(/\s+/).filter(Boolean)

    if (words.length === 0) {
      return { text: describe(w, await isSoundOn($)) }
    }

    const choice = words[1]

    if (words[0] === 'sound' && words.length === 2 && (choice === 'on' || choice === 'off')) {
      await $.store.set(SOUND_KEY, choice)

      const isApplied = await syncTheme($, w, true)

      if (choice === 'off') {
        return { text: 'Weather sound is off. Cues and ambience are silent.' }
      }

      return {
        text: isApplied
          ? 'Weather sound is on. Press the speaker to hear it.'
          : 'Weather sound is on, but this build did not take it, so the theme stays silent.',
      }
    }

    return { text: 'Usage: /weather, /weather sound on, /weather sound off.' }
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
    // (a resize, a remount, a mode switch) doesn't play it again.
    const isPlaying = isMoment(w, await $.clock.now())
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
      return next({ ...e, props: { ...e.props, tail: e.props.tail ? `${e.props.tail} · ${text}` : text } })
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
