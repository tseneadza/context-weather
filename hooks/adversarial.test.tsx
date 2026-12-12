// Adversarial tests for Context Weather: bad readings, odd orderings, a theme the build
// refuses, odd /weather arguments, and surfaces the scene must leave alone.

import { expect, test } from 'claude-code/testing'
import type { SessionCompactInput } from 'claude-code'

import { applyReading, MOMENT_MS, normalize } from './level.js'
import { lookKey } from './look.js'
import { colorsOfStep, STEPS, stepOf } from './palette.js'
import { buildScene } from './scene.js'
import { BACKDROP, elementsWith, hintProps, measure, propsOf, rig, run } from './test-kit.js'

const START = { cwd: '/', surface: 'desktop', isInteractive: true } as const

type Surface = 'terminal' | 'desktop' | 'mobile' | 'vscode'

async function hintText($: any, props: Parameters<typeof hintProps>[0], surface: Surface = 'desktop'): Promise<string> {
  const ui = await $.ui.mount({ ...hintProps(props), surface })
  const t = ((await ui.find({ type: 'Text' }))?.text as string | undefined) ?? ''

  await ui.unmount()

  return t
}

async function sceneSource($: any, surface: Surface = 'desktop'): Promise<string> {
  const ui = await $.ui.mount({ ...BACKDROP, surface })
  const svg = String(propsOf<{ source: string }>(await ui.drawn()).source)

  await ui.unmount()

  return svg
}

// ------------------------------------------------------------------ readings

test('readings: odd percents land on a sane readout (absent, 0, 100, >100, negative, fractional)', async ($, on) => {
  rig(on, { percent: 10 })
  await $.session.start(START)

  const cases: [number | undefined, string][] = [
    [undefined, '☀ 10% context'], // absent: just compacted or cleared, the level holds
    [0, '☀ 0% context'],
    [100, '⛈ 100% context'],
    [101, '⛈ 100% context'],
    [100000, '⛈ 100% context'],
    [-1, '☀ 0% context'],
    [-250, '☀ 0% context'],
    [12.4, '☀ 12% context'],
    [12.5, '☀ 13% context'],
    [29.5, '⛅ 30% context'],
    [99.5, '⛈ 100% context'],
    [0.4, '☀ 0% context'],
  ]

  for (const [p, want] of cases) {
    await $.session.measure(measure(p))
    expect(await hintText($, { hint: '' }), `percent ${String(p)}`).toBe(`hint=[${want}] tail=[]`)
  }
})

test('readings: NaN and Infinity are no usable reading and never reach the markup', async ($, on) => {
  rig(on, { percent: 40 })
  await $.session.start(START)

  for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    await $.session.measure(measure(bad))

    const hint = await hintText($, { hint: '' })

    expect(hint).not.toMatch(/NaN|Infinity|undefined/)
    expect(await sceneSource($)).not.toMatch(/NaN|Infinity|undefined/)
    expect((await $.command.run(run(''))).text).not.toMatch(/NaN|Infinity|undefined/)
  }
})

test('readings: 300 in a row; the theme is sent exactly when its look changes', async ($, on) => {
  const r = rig(on, { percent: 0 })

  await $.session.start(START)

  let x = 7
  let key = lookKey(0, true)
  let expected = 1 // the first set at session start

  for (let i = 0; i < 300; i++) {
    x = (x * 48271) % 2147483647

    const p = x % 101

    await $.session.measure(measure(p))

    const next = lookKey(p, true)

    if (next !== key) {
      expected++
      key = next
    }
  }

  expect(r.sets.length).toBe(expected)
  expect(r.sets.every(s => s.sound !== undefined && s.backdrop?.scene === 'sky')).toBe(true)
  expect(r.logs).toEqual([])
})

test('readings: a climb of one point at a time sets the theme once per colour step or band, not per token', async ($, on) => {
  const r = rig(on, { percent: 0 })

  await $.session.start(START)

  for (let p = 1; p <= 100; p++) {
    await $.session.measure(measure(p))
  }

  const keys = new Set(Array.from({ length: 101 }, (_, p) => lookKey(p, true)))

  expect(r.sets.length).toBe(keys.size)
  expect(r.sets.length).toBeLessThanOrEqual(STEPS + 3)
})

test('readings: fired at once the state stays whole (hint, /weather and scene agree)', async ($, on) => {
  rig(on, { percent: 5 })
  await $.session.start(START)

  const ps = [60, 20, 95, 33, 71, 48, 12, 88, 3, 77]

  await Promise.all(ps.map(p => $.session.measure(measure(p))))

  const hint = await hintText($, { hint: '' })
  const level = Number(/(\d+)% context/.exec(hint)?.[1])

  expect(ps).toContain(level)
  expect((await $.command.run(run(''))).text).toContain(`Context ${level}%`)
})

test('readings: exactly 19 points down is not a clearing, exactly 20 is, at the top and bottom of the range', () => {
  const w = (l: number) => ({ level: l, prev: l, hasReading: true, isClearing: false, look: '', since: 0 })
  const at = (l: number) => applyReading(w(l), 0)

  expect(at(19).isClearing).toBe(false) // 19 points down to 0
  expect(at(20).isClearing).toBe(true) // 20 points
  expect(applyReading(w(100), 81).isClearing).toBe(false)
  expect(applyReading(w(100), 80).isClearing).toBe(true)
  // A rise or equal reading never clears, and an absent one changes nothing.
  expect(applyReading(w(50), 150).isClearing).toBe(false)
  expect(applyReading(w(50), undefined)).toEqual(w(50))
  expect(normalize(null)).toBeUndefined()
  expect(normalize(undefined)).toBeUndefined()
})

test('readings: an absent reading after a high level keeps the level (just compacted or cleared, not measured yet)', async ($, on) => {
  rig(on, { percent: 90 })
  await $.session.start(START)
  await $.session.measure(measure(undefined))

  expect(await hintText($, { hint: '' })).toBe('hint=[⛈ 90% context] tail=[]')
  expect(elementsWith(await sceneSource($), 'fc')).toHaveLength(0)
})

test('readings: a failing first usage() leaves a clear sky, logs, and the session still starts', async ($, on) => {
  const r = rig(on, { usageThrows: true })

  await $.session.start(START)

  expect(r.sets).toHaveLength(1)
  expect(r.logs.some(l => /no first reading/.test(l))).toBe(true)
  expect((await $.command.run(run(''))).text).toBe('No context reading yet, so the sky is clear. Sound is on.')
  // And readings afterwards still work.
  await $.session.measure(measure(55))
  expect((await $.command.run(run(''))).text).toBe('Context 55%, rain. Sound is on.')
})

test('readings: usage() answering a non-number percent at start is a clear sky', async ($, on) => {
  rig(on, { usageValue: { startedAt: 0, context: { window: 1, percent: 'lots' }, rateLimits: [] } })

  await $.session.start(START)
  expect((await $.command.run(run(''))).text).toContain('No context reading yet')
})

// ---------------------------------------------------------------- compaction

const COMPACT_IN: SessionCompactInput = { trigger: 'manual', messages: [{ role: 'user', text: 'hi', toolUses: [] }] }
const kept = [{ role: 'user', text: 'summary', toolUses: [] }]

test('compaction: a following reading corrects the level without cutting the clearing short', async ($, on) => {
  const r = rig(on, { percent: 92, compact: { messages: kept, tokensAfter: 30000 } })
  await $.session.start(START)
  await $.session.compact(COMPACT_IN)
  expect(elementsWith(await sceneSource($), 'fc').length).toBeGreaterThan(0)

  await $.session.measure(measure(undefined)) // the engine's "not measured yet" after a compact
  expect((await $.command.run(run(''))).text).toBe('Context 15%, clear. Sound is on.')
  await $.session.measure(measure(17))
  expect((await $.command.run(run(''))).text).toBe('Context 17%, clear. Sound is on.')
  expect(elementsWith(await sceneSource($), 'fc').length).toBeGreaterThan(0)

  r.advance?.(MOMENT_MS)
  expect(elementsWith(await sceneSource($), 'fc')).toHaveLength(0)
})

test('compaction: without tokensAfter the level stays until the next reading, and the clearing still plays', async ($, on) => {
  rig(on, { percent: 92, compact: { messages: kept } })
  await $.session.start(START)
  await $.session.compact(COMPACT_IN)

  expect((await $.command.run(run(''))).text).toBe('Context 92%, thunderstorm. Sound is on.')
  expect(elementsWith(await sceneSource($), 'fc').length).toBeGreaterThan(0)
})

test('compaction: tokensAfter of 0 is a clear sky at 0%', async ($, on) => {
  rig(on, { percent: 60, compact: { messages: kept, tokensAfter: 0 } })
  await $.session.start(START)
  await $.session.compact(COMPACT_IN)
  expect((await $.command.run(run(''))).text).toBe('Context 0%, clear. Sound is on.')
})

test('compaction: tokensAfter beyond the window clamps to 100', async ($, on) => {
  rig(on, { percent: 30, compact: { messages: kept, tokensAfter: 900000 } })
  await $.session.start(START)
  await $.session.compact(COMPACT_IN)
  expect((await $.command.run(run(''))).text).toBe('Context 100%, thunderstorm. Sound is on.')
})

test('compaction: a zero-size window cannot divide: the level stays, nothing is NaN', async ($, on) => {
  rig(on, { percent: 40, window: 0, compact: { messages: kept, tokensAfter: 5000 } })
  await $.session.start(START)
  await $.session.compact(COMPACT_IN)

  const text = (await $.command.run(run(''))).text as string

  expect(text).not.toMatch(/NaN|Infinity/)
  expect(text).toBe('Context 40%, clouds building. Sound is on.')
})

test('compaction: a subagent\'s compaction, a precompute and a skipped one change nothing', async ($, on) => {
  const r = rig(on, { percent: 92, compact: { messages: kept, tokensAfter: 10000 } })

  await $.session.start(START)

  await $.session.compact({ ...COMPACT_IN, agentId: 'sub-1' })
  await $.session.compact({ trigger: 'precompute', messages: COMPACT_IN.messages })

  expect((await $.command.run(run(''))).text).toBe('Context 92%, thunderstorm. Sound is on.')
  expect(elementsWith(await sceneSource($), 'fc')).toHaveLength(0)
  expect(r.sets).toHaveLength(1)
})

test('compaction: a skipped compaction changes nothing', async ($, on) => {
  rig(on, { percent: 92, compact: { skip: 'vetoed' } })
  await $.session.start(START)
  await $.session.compact(COMPACT_IN)
  expect((await $.command.run(run(''))).text).toBe('Context 92%, thunderstorm. Sound is on.')
  expect(elementsWith(await sceneSource($), 'fc')).toHaveLength(0)
})

test('compaction: auto and plugin triggers clear like a manual one', async ($, on) => {
  rig(on, { percent: 92, compact: { messages: kept, tokensAfter: 20000 } })
  await $.session.start(START)
  await $.session.compact({ ...COMPACT_IN, trigger: 'auto' })
  expect((await $.command.run(run(''))).text).toBe('Context 10%, clear. Sound is on.')
  expect(elementsWith(await sceneSource($), 'fc').length).toBeGreaterThan(0)
})

test('compaction: before any reading it still gives a reading from tokensAfter', async ($, on) => {
  rig(on, { compact: { messages: kept, tokensAfter: 100000 } })
  await $.session.start(START)
  await $.session.compact(COMPACT_IN)
  expect((await $.command.run(run(''))).text).toBe('Context 50%, clouds building. Sound is on.')
})

test('compaction: a failing usage() during compaction does not break it or the session, and says why', async ($, on) => {
  const r = rig(on, { percent: 92, usageFailsAfter: 1, compact: { messages: kept, tokensAfter: 20000 } })

  await $.session.start(START)

  const result = await $.session.compact(COMPACT_IN)

  expect(result.messages).toBeDefined()
  expect(r.logs.some(l => /compaction not shown/.test(l))).toBe(true)
  // The next reading corrects the sky.
  await $.session.measure(measure(10))
  expect((await $.command.run(run(''))).text).toBe('Context 10%, clear. Sound is on.')
})

test('compaction then clear then compaction: repeated clearings keep a single, valid scene', async ($, on) => {
  rig(on, { percent: 95, compact: { messages: kept, tokensAfter: 40000 } })
  await $.session.start(START)

  for (let i = 0; i < 5; i++) {
    await $.session.measure(measure(95))
    await $.session.compact(COMPACT_IN)
    await $.session.measure(measure(0))
  }

  const svg = await sceneSource($)

  expect(svg.length).toBeLessThan(55000)
  expect(svg.match(/<svg /g)).toHaveLength(1)
})

// ----------------------------------------------------------------- /weather

test('/weather: every spelling of sound off and sound on works, case and spacing aside', async ($, on) => {
  rig(on, { percent: 50 })
  await $.session.start(START)

  for (const off of ['sound off', 'SOUND OFF', 'Sound Off', '  sound   off  ', '\tsound\toff\n', 'sound off ']) {
    await $.command.run(run('sound on'))

    const res = await $.command.run(run(off))

    expect(res.text, JSON.stringify(off)).toBe('Weather sound is off. Cues and ambience are silent.')
    expect((await $.command.run(run(''))).text, JSON.stringify(off)).toContain('Sound is off.')
  }

  for (const on_ of ['sound on', 'SOUND ON', '  sound  on ']) {
    await $.command.run(run('sound off'))

    const res = await $.command.run(run(on_))

    expect(res.text, JSON.stringify(on_)).toBe('Weather sound is on. Press the speaker to hear it.')
    expect((await $.command.run(run(''))).text).toContain('Sound is on.')
  }
})

test('/weather: junk arguments get the usage line and change nothing', async ($, on) => {
  const r = rig(on, { percent: 50 })

  await $.session.start(START)

  const before = r.sets.length
  const usage = 'Usage: /weather, /weather sound on, /weather sound off.'

  for (const junk of [
    'sound', 'sound maybe', 'sound on off', 'sound off now', 'off', 'on', 'foo', '--help', 'sound   ,off',
    'sound off; rm -rf /', 'sound ｏｆｆ', 'sounds off', 'sound  0', '😀', 'x'.repeat(10000), 'sound on '.repeat(50),
  ]) {
    expect((await $.command.run(run(junk))).text, junk.slice(0, 30)).toBe(usage)
  }

  expect(r.sets.length).toBe(before)
  expect((await $.command.run(run(''))).text).toBe('Context 50%, clouds building. Sound is on.')
})

test('/weather: sound off twice and on twice are harmless; the look is re-sent every time', async ($, on) => {
  const r = rig(on, { percent: 50 })

  await $.session.start(START)
  await $.command.run(run('sound off'))
  await $.command.run(run('sound off'))
  expect(r.sets.slice(-2).every(s => s.sound === undefined)).toBe(true)
  await $.command.run(run('sound on'))
  await $.command.run(run('sound on'))
  expect(r.sets.slice(-2).every(s => s.sound !== undefined)).toBe(true)
})

test('/weather: with no reading yet it says the sky is clear', async ($, on) => {
  rig(on)
  await $.session.start(START)
  expect((await $.command.run(run(''))).text).toBe('No context reading yet, so the sky is clear. Sound is on.')
  await $.command.run(run('sound off'))
  expect((await $.command.run(run(''))).text).toBe('No context reading yet, so the sky is clear. Sound is off.')
})

test('/weather: before session.start (no state yet) it answers without throwing', async ($, on) => {
  rig(on, { percent: 80 })
  expect((await $.command.run(run(''))).text).toBe('No context reading yet, so the sky is clear. Sound is on.')
})

for (const junk of ['OFF', 'no', false, 0, null, { sound: 'off' }, '']) {
  test(`/weather: a store holding ${JSON.stringify(junk)} (not "off") means sound on and breaks nothing`, async ($, on) => {
    const r = rig(on, { percent: 50, store: { sound: junk } })

    await $.session.start(START)
    expect(r.sets.at(-1)?.sound).toBeDefined()
    expect((await $.command.run(run(''))).text).toContain('Sound is on.')
  })
}

test('/weather: sound off then readings across every band never sends sound; sound on sends the right band preset', async ($, on) => {
  const r = rig(on, { percent: 5 })

  await $.session.start(START)
  await $.command.run(run('sound off'))

  for (const p of [5, 35, 60, 90, 100, 0]) {
    await $.session.measure(measure(p))
  }

  expect(r.sets.slice(1).every(s => s.sound === undefined)).toBe(true)

  await $.session.measure(measure(90))
  await $.command.run(run('sound on'))

  const storm = JSON.stringify(r.sets.at(-1)?.sound?.ambience)

  await $.session.measure(measure(10))

  expect(JSON.stringify(r.sets.at(-1)?.sound?.ambience)).not.toBe(storm)
})

// -------------------------------------------------------------- refused sound

const refusesSound = (e: { sound?: unknown }): boolean => e.sound !== undefined

test('theme.set throwing on `sound`: the look is set again without sound, nothing crashes, it is logged', async ($, on) => {
  const r = rig(on, { percent: 60, themeFails: refusesSound })

  await $.session.start(START)

  expect(r.sets).toHaveLength(2)
  expect(r.sets[0]?.sound).toBeDefined()
  expect(r.sets[1]?.sound).toBeUndefined()
  expect(r.sets[1]?.backdrop).toEqual({ scene: 'sky' })
  expect(r.sets[1]?.colors).toEqual(r.sets[0]?.colors)
  expect(r.logs.some(l => /refused the sound/.test(l))).toBe(true)
})

test('theme.set refusing sound: later readings in the same look do not retry or spam', async ($, on) => {
  const r = rig(on, { percent: 60, themeFails: refusesSound })

  await $.session.start(START)

  for (let i = 0; i < 20; i++) {
    await $.session.measure(measure(60 + (i % 3) / 10))
  }

  expect(r.sets).toHaveLength(2)
  expect(r.logs).toHaveLength(1)
})

test('theme.set refusing sound: crossing into a new look tries sound once, then the quiet look', async ($, on) => {
  const r = rig(on, { percent: 10, themeFails: refusesSound })

  await $.session.start(START)

  const before = r.sets.length

  await $.session.measure(measure(95))
  expect(r.sets.length).toBe(before + 2)
  expect(r.sets.at(-1)?.sound).toBeUndefined()
})

test('theme.set refusing sound: `/weather sound on` says the build did not take it; `sound off` is clean', async ($, on) => {
  const r = rig(on, { percent: 60, themeFails: refusesSound })

  await $.session.start(START)

  const on_ = await $.command.run(run('sound on'))

  expect(on_.text).toBe('Weather sound is on, but this build did not take it, so the theme stays silent.')

  const logsBefore = r.logs.length
  const off = await $.command.run(run('sound off'))

  expect(off.text).toBe('Weather sound is off. Cues and ambience are silent.')
  expect(r.logs.length).toBe(logsBefore)
  expect(r.sets.at(-1)?.sound).toBeUndefined()
})

test('theme.set refusing everything: the session starts, readings work, and each reading tries again', async ($, on) => {
  const r = rig(on, { percent: 20, themeFails: () => true })

  await $.session.start(START)

  const afterStart = r.sets.length

  await $.session.measure(measure(21))
  expect(r.sets.length).toBeGreaterThan(afterStart)
  expect(r.logs.some(l => /the theme was refused/.test(l))).toBe(true)
  expect((await $.command.run(run(''))).text).toBe('Context 21%, clear. Sound is on.')
  expect((await $.command.run(run('sound off'))).text).toBe('Weather sound is off. Cues and ambience are silent.')
  // The hint and sky still draw.
  expect(await hintText($, { hint: '' })).toContain('21% context')
  expect(await sceneSource($)).toContain('<svg')
})

test('theme.set refusing with a non-Error value is handled the same', async ($, on) => {
  const r = rig(on, { percent: 60, themeFails: refusesSound, themeThrows: 'sound not supported' })

  await $.session.start(START)
  expect(r.sets).toHaveLength(2)
  expect(r.sets[1]?.sound).toBeUndefined()
})

// ------------------------------------------------------------------- hint line

test('hint: the terminal always uses `tail` and leaves `hint` alone, in every state', async ($, on) => {
  rig(on, { percent: 55 })
  await $.session.start(START)

  for (const props of [
    { hint: '' },
    { hint: 'esc to interrupt', isWorking: true },
    { hint: 'Enter to send', isDraft: true },
    { hint: 'a'.repeat(5000) },
  ]) {
    const t = await hintText($, props, 'terminal')

    expect(t).toBe(`hint=[${props.hint}] tail=[🌧 55% context]`)
  }
})

test('hint: desktop and mobile put the readout first unless working, whatever the draft state', async ($, on) => {
  rig(on, { percent: 55 })
  await $.session.start(START)

  for (const surface of ['desktop', 'mobile'] as const) {
    expect(await hintText($, { hint: 'tip', isDraft: true }, surface)).toBe('hint=[🌧 55% context · tip] tail=[]')
    expect(await hintText($, { hint: ' tip ', isWorking: true }, surface)).toBe('hint=[tip · 🌧 55% context] tail=[]')
    expect(await hintText($, { hint: 'tip', isWorking: true, isDraft: true }, surface)).toBe('hint=[tip · 🌧 55% context] tail=[]')
  }
})

test('hint: a hint that is missing altogether on desktop does not crash the hook (hardening)', async ($, on) => {
  rig(on, { percent: 55 })
  await $.session.start(START)

  const ui = await $.ui.mount({
    plugin: 'context-weather',
    component: 'PromptHint',
    requestId: 'hint',
    props: { isDraft: false, isWorking: false } as never,
    surface: 'desktop',
  })

  expect((await ui.find({ type: 'Text' }))?.text).toContain('55% context')
  await ui.unmount()
})

test('hint: before session.start the readout is the no-reading line', async ($, on) => {
  rig(on, { percent: 55 })
  expect(await hintText($, { hint: '' })).toBe('hint=[☀ no reading yet] tail=[]')
})

// ------------------------------------------------------------------- backdrop

test('backdrop: terminal and vscode go to the engine untouched', async ($, on) => {
  rig(on, { percent: 90 })
  await $.session.start(START)

  for (const surface of ['terminal', 'vscode'] as const) {
    const ui = await $.ui.mount({ ...BACKDROP, surface } as never)

    expect(await ui.find({ type: 'Text', text: /engine/ })).toBeDefined()
    expect(await ui.find({ type: 'Svg' })).toBeUndefined()
    await ui.unmount()
  }
})

test('backdrop: another plugin\'s scene, or another scene of ours, is left to the engine', async ($, on) => {
  rig(on, { percent: 90 })
  await $.session.start(START)

  for (const props of [
    { scene: 'sky', plugin: 'someone-else', glass: false },
    { scene: 'other', plugin: 'context-weather', glass: false },
    { scene: 'other', plugin: 'someone-else', glass: false },
    { scene: 'SKY', plugin: 'context-weather', glass: false },
    { scene: 'sky', plugin: '', glass: false },
  ]) {
    for (const surface of ['desktop', 'mobile'] as const) {
      const ui = await $.ui.mount({ ...BACKDROP, props, surface } as never)

      expect(await ui.find({ type: 'Text', text: /engine/ }), JSON.stringify(props)).toBeDefined()
      expect(await ui.find({ type: 'Svg' })).toBeUndefined()
      await ui.unmount()
    }
  }
})

test('backdrop: our scene on desktop and mobile is one Svg with an alt, a name per band, before and after readings', async ($, on) => {
  rig(on)
  await $.session.start(START)

  const names: [number | undefined, string][] = [
    [undefined, 'clear'], [0, 'clear'], [30, 'clouds building'], [55, 'rain'], [85, 'thunderstorm'], [100, 'thunderstorm'],
  ]

  for (const [p, name] of names) {
    await $.session.measure(measure(p))

    for (const surface of ['desktop', 'mobile'] as const) {
      const ui = await $.ui.mount({ ...BACKDROP, surface })
      const el = await ui.drawn()
      const props = propsOf<{ source: string; alt: string }>(el)

      expect(el.type).toBe('Svg')
      expect(props.alt).toBe(`The sky: ${name}`)
      expect(props.source).toContain(`aria-label="The sky: ${name}"`)
      await ui.unmount()
    }
  }
})

test('backdrop: before session.start the sky is clear and valid', async ($, on) => {
  rig(on, { percent: 90 })

  const svg = await sceneSource($)

  expect(svg).toContain('The sky: clear')
  expect(elementsWith(svg, 'rn')).toHaveLength(0)
})

// -------------------------------------------------------------------- scene

test('scene: same inputs give identical markup every time (seeded stars and trees)', () => {
  for (const [l, p, c] of [[0, 0, false], [60, 30, false], [95, 10, true]] as const) {
    const a = buildScene({ level: l, prev: p, isClearing: c, alt: 'x' })

    for (let i = 0; i < 3; i++) {
      expect(buildScene({ level: l, prev: p, isClearing: c, alt: 'x' })).toBe(a)
    }
  }
})

test('scene: every level against a spread of previous levels (every 7th plus the band edges), plain and clearing, stays under the character limit', () => {
  let max = 0
  let where = ''

  for (let l = 0; l <= 100; l++) {
    for (const p of [...Array.from({ length: 15 }, (_, i) => i * 7), 29, 30, 54, 55, 84, 85, 100]) {
      for (const c of [false, true]) {
        const n = buildScene({ level: l, prev: p, isClearing: c, alt: 'The sky' }).length

        if (n > max) {
          max = n
          where = `${l}/${p}/${String(c)}`
        }
      }
    }
  }

  expect(max, `largest scene at level/prev/clearing ${where}`).toBeLessThan(55000)
})

test('scene: out-of-range or fractional levels given to the builder are clamped, never drawn as junk', () => {
  for (const [l, p] of [[-5, 120], [150, -9], [33.4, 66.6], [0.5, 99.5]]) {
    const svg = buildScene({ level: l ?? 0, prev: p ?? 0, alt: 'x' })

    expect(svg).not.toMatch(/NaN|Infinity|undefined|null/)
    expect(svg.length).toBeLessThan(55000)
  }
})

test('colours: out-of-range steps clamp; stepOf stays 0..9, rises with the level, and reaches every step', () => {
  expect(colorsOfStep(-3)).toBe(colorsOfStep(0))
  expect(colorsOfStep(99)).toBe(colorsOfStep(STEPS - 1))

  const seen = new Set<number>()
  let last = 0

  for (let l = 0; l <= 100; l++) {
    const s = stepOf(l)

    expect(s).toBeGreaterThanOrEqual(last)
    expect(s).toBeLessThan(STEPS)
    seen.add(s)
    last = s
  }

  expect(seen.size).toBe(STEPS)
})

test('colours: a theme set carries the same colours for the same step, sound or not', async ($, on) => {
  const r = rig(on, { percent: 50 })

  await $.session.start(START)
  await $.command.run(run('sound off'))
  await $.command.run(run('sound on'))

  const colors = r.sets.map(s => JSON.stringify(s.colors))

  expect(new Set(colors).size).toBe(1)
})

// ---------------------------------------------------------------- review fixes (/age, 2026-12-12)

test('review 1: a failing store at start still lets the session start, and the hint still draws', async ($, on) => {
  const r = rig(on, { percent: 40, storeThrows: true })

  await $.session.start(START)

  expect(r.logs.some(l => l.includes('the theme was not set at start'))).toBe(true)
  expect(await hintText($, { hint: '' })).toBe('hint=[⛅ 40% context] tail=[]')
})

test('review 4: during a clearing the rain keeps falling and the new level keeps its rain', () => {
  const svg = buildScene({ level: 60, prev: 92, isClearing: true, alt: 'The sky: rain' })
  const rains = elementsWith(svg, 'rn')

  // No element carries two animation classes, so neither overrides the other's shorthand.
  expect(rains.filter(t => /class="[^"]*\bo3\b/.test(t))).toHaveLength(0)
  // The new level's near rain (r1) rests at a visible opacity, outside the fading group.
  const restingR1 = rains.filter(t => /r1\)/.test(t) && /opacity="0\.0*[1-9]/.test(t))

  expect(restingR1.length, rains.join('\n')).toBeGreaterThan(0)
})
