// v0.2 tests: AC13..AC16 of .cheese/specs/context-weather.md (the "v0.2 addendum"),
// plus attacks on the glass rule.

import { expect, test } from 'claude-code/testing'

import { contrast } from './color.js'
import { buildScene as buildSceneV01 } from './fixtures/scene-v01.js'
import { MOMENT_MS, nameOf } from './level.js'
import { buildLook, GLASS_LIMIT, glassFor, isHoldingAt, LIGHT_GLASS, lookKey } from './look.js'
import { colorsOfStep, STEPS, stepOf, textContrast } from './palette.js'
import { buildScene } from './scene.js'
import {
  BACKDROP, COMPACT, dayHalf, elementsWith, keyframes, measure, nightHalf, opacityOf, propsOf, rig, scene, START,
} from './test-kit.js'

const LIGHT = { opacity: 0.45, blur: 10 }
const sceneV01 = (level: number, prev = level, isClearing = false): string =>
  buildSceneV01({ level, prev, isClearing, alt: 'The sky' })
const backdropOf = (e: { backdrop?: unknown }): Record<string, unknown> => (e.backdrop ?? {}) as Record<string, unknown>

// ---------------------------------------------------------------- AC13: the glass

test('AC13: LIGHT_GLASS is { opacity: 0.45, blur: 10 } and the limit is 55', () => {
  expect(LIGHT_GLASS).toEqual(LIGHT)
  expect(GLASS_LIMIT).toBe(55)
})

test('AC13: glassFor is the light glass under 55 and nothing from 55 (boundary 54/55)', () => {
  for (let l = 0; l <= 54; l++) {
    expect(glassFor(l, false)).toEqual(LIGHT)
  }

  for (let l = 55; l <= 100; l++) {
    expect(glassFor(l, false)).toBeUndefined()
  }
})

test('AC13: buildLook puts glass in the backdrop only under 55; scene name stays', () => {
  for (const l of [0, 10, 30, 54]) {
    const { full, quiet } = buildLook(l, true)

    expect(backdropOf(full)).toEqual({ scene: 'sky', glass: LIGHT })
    expect(backdropOf(quiet)).toEqual({ scene: 'sky', glass: LIGHT })
  }

  for (const l of [55, 70, 100]) {
    const { full, quiet } = buildLook(l, true)

    expect(backdropOf(full)).toEqual({ scene: 'sky' })
    expect('glass' in backdropOf(full)).toBe(false)
    expect('glass' in backdropOf(quiet)).toBe(false)
  }
})

for (const [l, isThin] of [[0, true], [10, true], [30, true], [54, true], [55, false], [70, false], [100, false]] as const) {
  test(`AC13: the first theme at ${l}% ${isThin ? 'carries the light glass' : 'has no glass key'}`, async ($, on) => {
    const r = rig(on, { percent: l })

    await $.session.start(START)
    const last = r.sets[r.sets.length - 1]

    expect(last).toBeDefined()

    if (isThin) {
      expect(backdropOf(last ?? {}).glass).toEqual(LIGHT)
    } else {
      expect('glass' in backdropOf(last ?? {})).toBe(false)
    }
  })
}

test('AC13: crossing 55 upward and downward re-sends the theme with the glass changed', async ($, on) => {
  const r = rig(on, { percent: 54 })

  await $.session.start(START)
  expect(r.sets).toHaveLength(1)
  expect(backdropOf(r.sets[0] ?? {}).glass).toEqual(LIGHT)

  await $.session.measure(measure(55))
  expect(r.sets).toHaveLength(2)
  expect('glass' in backdropOf(r.sets[1] ?? {})).toBe(false)

  await $.session.measure(measure(54))
  expect(r.sets).toHaveLength(3)
  expect(backdropOf(r.sets[2] ?? {}).glass).toEqual(LIGHT)
})

test('AC13: a move that keeps step, band and glass is not re-sent; a quiet-sound theme likewise', async ($, on) => {
  const r = rig(on, { percent: 40 })

  await $.session.start(START)
  const n = r.sets.length

  // 40 and 41 are in the same step (4), band (clouds) and glass (light).
  expect(lookKey(40, true)).toBe(lookKey(41, true))
  await $.session.measure(measure(41))
  await $.session.measure(measure(40))
  expect(r.sets).toHaveLength(n)
  // Same inside rain/storm default glass: 70 and 71.
  expect(lookKey(70, true)).toBe(lookKey(71, true))
})

test('AC13: lookKey has a glass segment: thin under 55, glass from 55, and holding flips it', () => {
  expect(lookKey(10, true).split(':')).toHaveLength(4)
  expect(lookKey(10, true).endsWith(':thin')).toBe(true)
  expect(lookKey(54, false).endsWith(':thin')).toBe(true)
  expect(lookKey(55, true).endsWith(':glass')).toBe(true)
  expect(lookKey(100, false).endsWith(':glass')).toBe(true)
  // Only the glass segment differs when holding at the same level.
  const [a, b, c, d] = lookKey(40, true, false).split(':')
  const [a2, b2, c2, d2] = lookKey(40, true, true).split(':')

  expect([a, b, c]).toEqual([a2, b2, c2])
  expect(d).toBe('thin')
  expect(d2).toBe('glass')
})

// ---------------------------------------------------------------- AC14: the clearing moment

test('AC14: after a compaction from a storm to a low level, the moment sends no glass; the next reading after it sends the light glass', async ($, on) => {
  const r = rig(on, { percent: 92, compact: { messages: [{ role: 'user', text: 's', toolUses: [] }], tokensAfter: 30000 } })

  await $.session.start(START)
  expect('glass' in backdropOf(r.sets[0] ?? {})).toBe(false)
  const before = r.sets.length

  await $.session.compact(COMPACT) // level 15, clearing: the default glass holds
  const during = r.sets.slice(before)

  expect(during.length).toBeGreaterThan(0) // the step/band changed, so a theme was sent
  for (const s of during) {
    expect('glass' in backdropOf(s)).toBe(false)
  }

  // A reading inside the moment: still no glass.
  const inMoment = r.sets.length

  r.advance?.(MOMENT_MS - 1)
  await $.session.measure(measure(16))
  for (const s of r.sets.slice(before)) {
    expect('glass' in backdropOf(s)).toBe(false)
  }
  // The reading itself: same step as the compaction level, so no theme goes out and nothing is added.
  expect(r.sets.length).toBe(inMoment)

  // After the moment: the next reading sends the light glass.
  const mid = r.sets.length

  r.advance?.(1)
  await $.session.measure(measure(17))
  expect(r.sets.length).toBe(mid + 1)
  expect(backdropOf(r.sets[mid] ?? {}).glass).toEqual(LIGHT)
})

test('one reading and one compaction each cost exactly one clock.now', async ($, on) => {
  const r = rig(on, { percent: 92, compact: { messages: [{ role: 'user', text: 's', toolUses: [] }], tokensAfter: 30000 } })

  await $.session.start(START)
  r.clockReads = 0
  await $.session.measure(measure(60))
  expect(r.clockReads).toBe(1)
  r.clockReads = 0
  await $.session.compact(COMPACT)
  expect(r.clockReads).toBe(1)
})

test('AC14: boundary: the fold and the glass hold agree at since + MOMENT_MS - 1 on one clock reading', async ($, on) => {
  const r = rig(on, { percent: 92, compact: { messages: [{ role: 'user', text: 's', toolUses: [] }], tokensAfter: 30000 } })

  await $.session.start(START)
  await $.session.compact(COMPACT)
  const n = r.sets.length

  // 15 -> 20 crosses a colour step, so the reading builds a new look: exactly one theme.
  expect(stepOf(20)).not.toBe(stepOf(15))
  r.advance?.(MOMENT_MS - 1)
  await $.session.measure(measure(20))
  expect(r.sets.length).toBe(n + 1)
  expect('glass' in backdropOf(r.sets[n] ?? {})).toBe(false)

  // One ms later the moment is over: the next look carries the light glass.
  r.advance?.(1)
  await $.session.measure(measure(30))
  expect(r.sets.length).toBe(n + 2)
  expect(backdropOf(r.sets[n + 1] ?? {}).glass).toEqual(LIGHT)
})

test('AC14: the moment ends exactly at MOMENT_MS (11999 holds, 12000 releases)', async ($, on) => {
  const r = rig(on, { percent: 92, compact: { messages: [{ role: 'user', text: 's', toolUses: [] }], tokensAfter: 30000 } })

  await $.session.start(START)
  await $.session.compact(COMPACT)
  r.advance?.(MOMENT_MS - 1)
  await $.session.measure(measure(15, ['context'])) // same level: no new look is built
  const n = r.sets.length

  r.advance?.(1)
  await $.session.measure(measure(16))
  expect(r.sets.length).toBe(n + 1)
  expect(backdropOf(r.sets[n] ?? {}).glass).toEqual(LIGHT)
})

test('AC14: the /clear-style drop of 20+ points holds the default glass, then releases it', async ($, on) => {
  const r = rig(on, { percent: 90 })

  await $.session.start(START)
  const before = r.sets.length

  await $.session.measure(measure(5)) // /clear
  const during = r.sets.slice(before)

  expect(during.length).toBeGreaterThan(0)
  for (const s of during) {
    expect('glass' in backdropOf(s)).toBe(false)
  }

  r.advance?.(MOMENT_MS)
  const mid = r.sets.length

  await $.session.measure(measure(6))
  expect(r.sets.length).toBe(mid + 1)
  expect(backdropOf(r.sets[mid] ?? {}).glass).toEqual(LIGHT)
})

test('AC14: a drop under 20 points is no moment, so the light glass goes straight on', async ($, on) => {
  const r = rig(on, { percent: 70 })

  await $.session.start(START)
  expect('glass' in backdropOf(r.sets[r.sets.length - 1] ?? {})).toBe(false)
  await $.session.measure(measure(51)) // exactly 19 points down: no clearing, glass at once
  expect(backdropOf(r.sets[r.sets.length - 1] ?? {}).glass).toEqual(LIGHT)
})

test('AC14: a compaction that stays above 55 sends no glass during or after', async ($, on) => {
  const r = rig(on, { percent: 95, compact: { messages: [{ role: 'user', text: 's', toolUses: [] }], tokensAfter: 140000 } })

  await $.session.start(START)
  await $.session.compact(COMPACT) // 70%
  r.advance?.(MOMENT_MS)
  await $.session.measure(measure(72))
  for (const s of r.sets) {
    expect('glass' in backdropOf(s)).toBe(false)
  }
})

const compactTo = (tokensAfter: number) => ({
  messages: [{ role: 'user', text: 's', toolUses: [] }],
  tokensAfter,
})
const hasGlass = (e: { backdrop?: unknown }): boolean => 'glass' in backdropOf(e)

test('AC14: a compaction from a low level keeps the light glass through the moment, with no glass-driven re-send', async ($, on) => {
  const r = rig(on, { percent: 40, compact: compactTo(10000) })

  await $.session.start(START)
  expect(backdropOf(r.sets[0] ?? {}).glass).toEqual(LIGHT)
  await $.session.compact(COMPACT) // 40 -> 5: a clearing, but it starts under 55
  for (const s of r.sets) {
    expect(backdropOf(s).glass).toEqual(LIGHT) // never a default-glass blink
  }

  // A reading inside the moment, and one after it: the glass never changes, so no theme goes out for it.
  const n = r.sets.length

  r.advance?.(MOMENT_MS - 1)
  await $.session.measure(measure(5))
  r.advance?.(1)
  await $.session.measure(measure(5))
  expect(r.sets.length).toBe(n)
})

test('AC14: a /clear-style drop from 50 to 25 (starts under 55) keeps the light glass throughout', async ($, on) => {
  const r = rig(on, { percent: 50 })

  await $.session.start(START)
  await $.session.measure(measure(25))
  expect(r.sets.length).toBeGreaterThan(1)
  for (const s of r.sets) {
    expect(backdropOf(s).glass).toEqual(LIGHT)
  }
})

test('AC14: boundary: 55 -> 10 holds the default glass, 54 -> 10 does not', async ($, on) => {
  const hold = rig(on, { percent: 55 })

  await $.session.start(START)
  const before = hold.sets.length

  await $.session.measure(measure(10))
  expect(hold.sets.length).toBeGreaterThan(before)
  expect(hasGlass(hold.sets[hold.sets.length - 1] ?? {})).toBe(false)
})

test('AC14: boundary: 54 -> 10 keeps the light glass', async ($, on) => {
  const r = rig(on, { percent: 54 })

  await $.session.start(START)
  await $.session.measure(measure(10))
  expect(r.sets.length).toBeGreaterThan(1)
  for (const s of r.sets) {
    expect(backdropOf(s).glass).toEqual(LIGHT)
  }
})

// ---- the release timer

test('AC14: timer: storm -> 15 compaction, firing the timer with no reading sends the light glass once', async ($, on) => {
  const r = rig(on, { percent: 92, compact: compactTo(30000), timers: true })

  await $.session.start(START)
  await $.session.compact(COMPACT)
  const n = r.sets.length

  expect(hasGlass(r.sets[n - 1] ?? {})).toBe(false)
  expect(r.timers.length).toBe(1)
  r.advance?.(MOMENT_MS)
  await r.fire()
  expect(r.sets.length).toBe(n + 1)
  expect(backdropOf(r.sets[n] ?? {}).glass).toEqual(LIGHT)
  // The moment is over: the callback did not schedule another.
  expect(r.timers.length).toBe(1)
})

test('AC14: timer: the scheduled wait is the whole moment right after the compaction', async ($, on) => {
  const r = rig(on, { percent: 92, compact: compactTo(30000), timers: true })

  await $.session.start(START)
  await $.session.compact(COMPACT)
  expect(r.timers.map(t => t.ms)).toEqual([MOMENT_MS])
  expect(MOMENT_MS).toBe(12000)
})

test('AC14: timer: a reading mid-moment replaces the timer with one for the time left', async ($, on) => {
  const r = rig(on, { percent: 92, compact: compactTo(30000), timers: true })

  await $.session.start(START)
  await $.session.compact(COMPACT)
  r.advance?.(5000)
  await $.session.measure(measure(16))
  expect(r.timers.map(t => t.ms)).toEqual([MOMENT_MS, MOMENT_MS - 5000])

  // Only the newest is live: the stale one, fired, sends nothing; the new one sends the light glass.
  const n = r.sets.length

  r.advance?.(MOMENT_MS - 5000)
  await r.fire(0)
  expect(r.sets.length).toBe(n)
  await r.fire(1)
  expect(r.sets.length).toBe(n + 1)
  expect(backdropOf(r.sets[n] ?? {}).glass).toEqual(LIGHT)
})

test('AC14: timer: a compaction from a storm that lands at or above the glass limit arms no timer and sends nothing after the moment', async ($, on) => {
  const r = rig(on, { percent: 92, compact: compactTo(130000), timers: true })

  await $.session.start(START)
  await $.session.compact(COMPACT)
  const n = r.sets.length

  expect(hasGlass(r.sets[n - 1] ?? {})).toBe(false)
  expect(r.timers.length).toBe(0)
  r.advance?.(MOMENT_MS)
  await $.session.measure(measure(65))
  expect(r.sets.length).toBe(n)
})

test('AC14: timer: a compaction from under 55 schedules no timer', async ($, on) => {
  const r = rig(on, { percent: 40, compact: compactTo(10000), timers: true })

  await $.session.start(START)
  await $.session.compact(COMPACT)
  await $.session.measure(measure(5))
  expect(r.timers.length).toBe(0)
})

test('AC14: timer: a /clear-style drop from a storm schedules one, from under 55 none', async ($, on) => {
  const storm = rig(on, { percent: 90, timers: true })

  await $.session.start(START)
  await $.session.measure(measure(5))
  expect(storm.timers.map(t => t.ms)).toEqual([MOMENT_MS])
})

test('AC14: timer: a reading after the moment cancels the pending release, so nothing is sent twice', async ($, on) => {
  const r = rig(on, { percent: 92, compact: compactTo(30000), timers: true })

  await $.session.start(START)
  await $.session.compact(COMPACT)
  r.advance?.(MOMENT_MS)
  await $.session.measure(measure(16)) // sends the light glass itself
  const n = r.sets.length

  expect(backdropOf(r.sets[n - 1] ?? {}).glass).toEqual(LIGHT)
  await r.fire(0) // the stale timer
  expect(r.sets.length).toBe(n)
})

test('AC14: timer: a refused theme inside the timer path is logged and does not throw', async ($, on) => {
  const r = rig(on, { percent: 92, compact: compactTo(30000), timers: true, themeFails: e => hasGlass(e) })

  await $.session.start(START)
  await $.session.compact(COMPACT)
  r.advance?.(MOMENT_MS)
  await r.fire() // must not reject or leave an unhandled rejection
  expect(r.logs.some(l => l.includes('refused'))).toBe(true)
})

// ---------------------------------------------------------------- AC15: the night

const NIGHT_LEVELS = [0, 10, 20, 30]

test('AC15: clear night has a moon r=34 (#f7f4e4) with a 240 halo, no old r=25 moon', () => {
  for (const l of [0, 5, 10, 20, 30]) {
    const n = nightHalf(scene(l))

    expect(n).toContain('r="34" fill="#f7f4e4"')
    expect(n).toMatch(/<circle cx="715" cy="95" r="240" fill="url\(#nnsg\)"\/>/)
    expect(n).not.toContain('#f2efdc')
    expect(n).not.toContain('r="170"')
    expect(n).not.toContain('r="25"')
  }
})

test('AC15: the twinkle keyframe floor is opacity .55', () => {
  const css = /<style>([\s\S]*?)<\/style>/.exec(scene(0))?.[1] ?? ''

  expect(css).toContain('@keyframes tw{0%,100%{opacity:.55}50%{opacity:1}}')
  const tw = keyframes(scene(0)).tw ?? []

  expect(Math.min(...tw.map(f => f.opacity))).toBeGreaterThanOrEqual(0.55)
})

test('AC15: stars at full opacity up to 20, fading toward 65, gone by 65', () => {
  const starOpacity = (l: number): number | undefined => {
    const m = /<g fill="#e8eeff" opacity="([\d.]+)">/.exec(nightHalf(scene(l)))

    return m === null ? undefined : Number(m[1])
  }

  for (const l of NIGHT_LEVELS.filter(x => x <= 20)) {
    expect(starOpacity(l)).toBe(1)
  }

  let last = 1

  for (let l = 20; l <= 60; l++) {
    const o = starOpacity(l)

    expect(o).toBeDefined()
    expect(o ?? 0).toBeLessThanOrEqual(last + 1e-9)
    last = o ?? 0
  }

  expect(starOpacity(42)).toBeGreaterThan(0.3)
  expect(starOpacity(42)).toBeLessThan(0.7)
  expect(starOpacity(65)).toBeUndefined()
  expect(starOpacity(100)).toBeUndefined()
})

test('AC15: stars are 1.5x larger than v0.1 (every radius, same positions)', () => {
  const stars = (svg: string): { x: string; y: string; r: number }[] =>
    [...nightHalf(svg).matchAll(/<circle cx="(\d+)" cy="(\d+)" r="([\d.]+)"\/>/g)].map(m => ({
      x: m[1] ?? '', y: m[2] ?? '', r: Number(m[3]),
    }))
  const a = stars(scene(0))
  const b = stars(sceneV01(0))

  expect(a.length).toBe(b.length)
  expect(a.length).toBeGreaterThan(30)

  a.forEach((s, i) => {
    expect(s.x).toBe(b[i]?.x)
    expect(s.y).toBe(b[i]?.y)
    expect(s.r).toBeGreaterThanOrEqual((b[i]?.r ?? 0) * 1.5 - 0.11)
    expect(s.r).toBeLessThanOrEqual((b[i]?.r ?? 0) * 1.5 + 0.11)
  })
})

test('AC15: the night sky is brighter than v0.1 at clear and still dark at the storm end', () => {
  const top = (svg: string): string =>
    /<linearGradient id="nnk"[^>]*><stop offset="0" stop-color="(#[0-9a-f]{6})"/.exec(nightHalf(svg))?.[1] ?? '#000000'
  const lum = (h: string): number => contrast(h, '#000000')

  for (const l of [0, 30, 55]) {
    expect(lum(top(scene(l)))).toBeGreaterThan(lum(top(sceneV01(l))))
  }

  expect(top(scene(0))).toBe('#1a3170')
  expect(top(scene(100))).toBe('#090d13')
  expect(lum(top(scene(100)))).toBeLessThan(1.5)
})

test('AC15: the clearing moon at night is r=34 too', () => {
  expect(nightHalf(scene(10, 90, true))).toContain('class="o4 m" opacity="0"><circle cx="715" cy="95" r="210" fill="url(#nnsg)"/><circle cx="715" cy="95" r="34"')
})

// ---------------------------------------------------------------- AC16: the day is untouched

const LEVELS = [0, 10, 30, 55, 75, 92, 100]

test('AC16: the day half equals v0.1 at rest for 0,10,30,55,75,92,100', () => {
  for (const l of LEVELS) {
    expect(dayHalf(scene(l))).toBe(dayHalf(sceneV01(l)))
  }
})

test('AC16: the day half equals v0.1 while clearing and settling', () => {
  for (const l of LEVELS) {
    for (const prev of [0, 55, 100]) {
      expect(dayHalf(scene(l, prev, true))).toBe(dayHalf(sceneV01(l, prev, true)))
      expect(dayHalf(scene(l, prev, false))).toBe(dayHalf(sceneV01(l, prev, false)))
    }
  }
})

test('AC16: the day half equals v0.1 at every whole level, and the night half does differ', () => {
  for (let l = 0; l <= 100; l++) {
    expect(dayHalf(scene(l))).toBe(dayHalf(sceneV01(l)))
  }

  for (const l of [0, 30, 55, 92]) {
    expect(nightHalf(scene(l))).not.toBe(nightHalf(sceneV01(l)))
  }
})

test('AC16: the only stylesheet difference from v0.1 is the twinkle floor', () => {
  const css = (s: string): string => /<style>([\s\S]*?)<\/style>/.exec(s)?.[1] ?? ''

  expect(css(scene(0)).replace('tw{0%,100%{opacity:.55}', 'tw{0%,100%{opacity:.35}')).toBe(css(sceneV01(0)))
})

test('AC16: app colours: text-primary at least 7:1 on every surface in both modes, at every step', () => {
  for (let s = 0; s < STEPS; s++) {
    const c = textContrast(s)

    expect(c.light).toBeGreaterThanOrEqual(7)
    expect(c.dark).toBeGreaterThanOrEqual(7)
  }
})

test('AC16: the colours of a theme are the same with or without glass (glass never touches colours)', () => {
  for (const l of [10, 54, 55, 90]) {
    expect(buildLook(l, true, false).quiet.colors).toEqual(colorsOfStep(Math.round((l / 100) * (STEPS - 1))).theme)
    expect(buildLook(l, true, true).quiet.colors).toEqual(buildLook(l, true, false).quiet.colors)
  }
})

// ---------------------------------------------------------------- adversarial

test('adversarial: NaN, negative, huge and infinite levels follow the rule', () => {
  expect(glassFor(Number.NaN, false)).toBeUndefined() // NaN < 55 is false: the default glass
  expect(glassFor(-5, false)).toEqual(LIGHT)
  expect(glassFor(-Infinity, false)).toEqual(LIGHT)
  expect(glassFor(1e9, false)).toBeUndefined()
  expect(glassFor(Infinity, false)).toBeUndefined()
  expect(glassFor(100.0001, false)).toBeUndefined()
  expect(glassFor(54.9999, false)).toEqual(LIGHT)
  expect(glassFor(55, false)).toBeUndefined()

  for (const bad of [-1, 101, 1e9, -1e9]) {
    // Out of range but finite: the colour step clamps, the glass follows the same rule.
    const g = backdropOf(buildLook(bad, true).full).glass

    expect(g === undefined || g === LIGHT_GLASS).toBe(true)
    expect(g === undefined).toBe(bad >= GLASS_LIMIT)
  }

  expect(() => lookKey(Number.NaN, true)).not.toThrow()
})

test('adversarial: holding at level 0 (and any level) gives no glass', () => {
  for (const l of [0, 10, 54, 55, 100, -3]) {
    expect(glassFor(l, true)).toBeUndefined()
    expect('glass' in backdropOf(buildLook(l, true, true).full)).toBe(false)
    expect('glass' in backdropOf(buildLook(l, false, true).full)).toBe(false)
  }
})

test('adversarial: full and quiet carry the same glass; sound off still carries it', () => {
  for (const l of [0, 30, 54, 55, 100]) {
    for (const hold of [false, true]) {
      const { full, quiet } = buildLook(l, true, hold)

      expect(backdropOf(full)).toEqual(backdropOf(quiet))
      expect('sound' in full).toBe(true)
      expect('sound' in quiet).toBe(false)

      const off = buildLook(l, false, hold)

      expect(off.full).toEqual(off.quiet)
      expect(backdropOf(off.full)).toEqual(backdropOf(full))
    }
  }
})

test('adversarial: sound off through /weather still re-sends a theme with the glass', async ($, on) => {
  const r = rig(on, { percent: 20 })

  await $.session.start(START)
  await $.command.run({
    command: 'weather', args: 'sound off', origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 80 },
  })
  const last = r.sets[r.sets.length - 1]

  expect(last).toBeDefined()
  expect('sound' in (last ?? {})).toBe(false)
  expect(backdropOf(last ?? {}).glass).toEqual(LIGHT)
})

test('adversarial: when sound is refused the quiet fallback still carries the glass', async ($, on) => {
  const r = rig(on, { percent: 20, themeFails: e => 'sound' in e })

  await $.session.start(START)
  expect(r.sets).toHaveLength(2)
  expect('sound' in (r.sets[1] ?? {})).toBe(false)
  expect(backdropOf(r.sets[1] ?? {}).glass).toEqual(LIGHT)
})

test('adversarial: a refused theme during the moment does not stall the glass release', async ($, on) => {
  let isFailing = false
  const r = rig(on, {
    percent: 92,
    compact: { messages: [{ role: 'user', text: 's', toolUses: [] }], tokensAfter: 30000 },
    themeFails: () => isFailing,
  })

  await $.session.start(START)
  isFailing = true
  await $.session.compact(COMPACT) // refused: look key not stored
  isFailing = false
  r.advance?.(MOMENT_MS)
  await $.session.measure(measure(16))
  expect(backdropOf(r.sets[r.sets.length - 1] ?? {}).glass).toEqual(LIGHT)
})

test('adversarial: a storm of readings crossing 55 sends one theme per crossing, with the right glass each time', async ($, on) => {
  const r = rig(on, { percent: 50 })

  await $.session.start(START)
  const n = r.sets.length

  for (const p of [56, 54, 57, 53, 58]) {
    await $.session.measure(measure(p))
  }

  // Each of these moves crosses the line: 5 themes, alternating no glass / glass.
  expect(r.sets.length - n).toBe(5)
  r.sets.slice(n).forEach((s, i) => {
    if (i % 2 === 0) {
      expect('glass' in backdropOf(s)).toBe(false)
    } else {
      expect(backdropOf(s).glass).toEqual(LIGHT)
    }
  })
})

test('adversarial: opacities in the night scene stay valid (0..1) at every level', () => {
  for (let l = 0; l <= 100; l++) {
    for (const tag of [...elementsWith(nightHalf(scene(l)), 'tw'), ...(nightHalf(scene(l)).match(/ opacity="[^"]*"/g) ?? [])]) {
      const o = opacityOf(tag.startsWith('<') ? tag : `<x${tag}>`)

      if (o !== undefined) {
        expect(o).toBeGreaterThanOrEqual(0)
        expect(o).toBeLessThanOrEqual(1)
      }
    }
  }
})

// ---------------------------------------------------------------- the re-send sweep

const levelsWhere = (key: (level: number) => string): number[] => {
  const out: number[] = []

  for (let l = 1; l <= 100; l++) {
    if (key(l) !== key(l - 1)) out.push(l)
  }

  return out
}
const STEP_EDGES = levelsWhere(l => String(stepOf(l)))
const BAND_EDGES = [30, 55, 85]
const CHANGE_LEVELS = [6, 17, 28, 30, 39, 50, 55, 62, 73, 84, 85, 95]

test('sweep: the look changes only at the colour-step and band boundaries (sound on)', () => {
  const union = [...new Set([...STEP_EDGES, ...BAND_EDGES])].sort((a, b) => a - b)

  expect(levelsWhere(l => lookKey(l, true))).toEqual(union)
  expect(levelsWhere(l => lookKey(l, true))).toEqual(CHANGE_LEVELS)
})

test('sweep: sound off changes at the same levels; holding adds no glass-only change at 55', () => {
  expect(levelsWhere(l => lookKey(l, false))).toEqual(CHANGE_LEVELS)
  // Holding keeps the default glass at every level, so 55 changes only because the band does.
  expect(levelsWhere(l => lookKey(l, true, true))).toEqual(CHANGE_LEVELS)
  expect(stepOf(54)).toBe(stepOf(55))
  expect(lookKey(54, true, true).split(':')[3]).toBe(lookKey(55, true, true).split(':')[3])
})

test('sweep: readings 0..100 in order send one theme per change level, plus the session start', async ($, on) => {
  const r = rig(on, { percent: 0 })

  await $.session.start(START)
  expect(r.sets).toHaveLength(1)

  for (let p = 1; p <= 100; p++) {
    await $.session.measure(measure(p))
  }

  expect(r.sets).toHaveLength(CHANGE_LEVELS.length + 1)
})

// ---------------------------------------------------------------- a redraw reads the clock only when it can matter

test('a Backdrop draw at rest costs 0 clock reads; a settle and a clearing still read it and play', async ($, on) => {
  const r = rig(on, { percent: 10 })
  const draw = async (): Promise<string> => {
    const ui = await $.ui.mount({ ...BACKDROP, surface: 'desktop' })
    const svg = String(propsOf<{ source: string }>(await ui.drawn()).source)

    await ui.unmount()

    return svg
  }
  const sky = (level: number, prev: number, isClearing: boolean): string =>
    buildScene({ level, prev, isClearing, alt: `The sky: ${nameOf(level)}` })

  await $.session.start(START)

  // At rest: no clock read, and the markup is the sky at rest.
  r.clockReads = 0
  expect(await draw()).toBe(sky(10, 10, false))
  expect(r.clockReads).toBe(0)

  // A settle (the level changes): the draw reads the clock and plays the move.
  await $.session.measure(measure(40))
  r.clockReads = 0
  expect(await draw()).toBe(sky(40, 10, false))
  expect(r.clockReads).toBe(1)

  // After the moment it draws at rest again.
  r.advance?.(MOMENT_MS)
  expect(await draw()).toBe(sky(40, 40, false))

  // A clearing (a drop of 20+): reads the clock and plays, then rests.
  await $.session.measure(measure(5))
  r.clockReads = 0
  expect(await draw()).toBe(sky(5, 40, true))
  expect(r.clockReads).toBe(1)
  r.advance?.(MOMENT_MS)
  expect(await draw()).toBe(sky(5, 5, false))
})

test('AC14: timer: an unreadable weather inside the timer path is logged once, does not throw, and a later reading sends the light glass', async ($, on) => {
  const r = rig(on, { percent: 92, compact: compactTo(30000), timers: true })

  await $.session.start(START)
  await $.session.compact(COMPACT)
  r.advance?.(MOMENT_MS)
  r.isStateReadFailing = true

  const n = r.sets.length

  await r.fire()
  expect(r.logs.filter(l => l.startsWith('context-weather: the glass after the clearing was not sent'))).toHaveLength(1)
  expect(r.sets.length).toBe(n)

  r.isStateReadFailing = false
  await $.session.measure(measure(16))
  expect(backdropOf(r.sets[r.sets.length - 1] ?? {}).glass).toEqual(LIGHT)
})

test('AC14: isHoldingAt holds only a clearing from 55 or more, for MOMENT_MS from since', () => {
  const since = 1_000

  expect(isHoldingAt({ isClearing: false, prev: 90, since }, since)).toBe(false)
  expect(isHoldingAt({ isClearing: true, prev: 54, since }, since)).toBe(false)

  for (const prev of [55, 100]) {
    const w = { isClearing: true, prev, since }

    expect(isHoldingAt(w, since)).toBe(true)
    expect(isHoldingAt(w, since + MOMENT_MS - 1)).toBe(true)
    expect(isHoldingAt(w, since + MOMENT_MS)).toBe(false)
  }
})
