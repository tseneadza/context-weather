// Acceptance tests for Context Weather: AC1..AC12 of .cheese/specs/context-weather.md,
// the ones a headless run can reach, plus the outside-the-box fixes the spec marks required.

import { expect, test } from 'claude-code/testing'

import { contrast, luminance } from './color.js'
import { bandOf, MOMENT_MS } from './level.js'
import { colorsOfStep, STEPS, textContrast } from './palette.js'
import { buildScene } from './scene.js'
import { presetOf, soundFor } from './sound.js'
import {
  BACKDROP, dayHalf, elementsWith, hintProps, keyframes, measure, nightHalf, opacityOf, propsOf, pulses, rig, run,
} from './test-kit.js'

const scene = (level: number, prev = level, isClearing = false): string =>
  buildScene({ level, prev, isClearing, alt: 'The sky' })

/** First stop colour of the day sky gradient (`dnk`: the top of the sky). */
const skyTop = (svg: string): string => {
  const m = /<linearGradient id="dnk"[^>]*><stop offset="0" stop-color="(#[0-9a-f]{6})"/.exec(svg)

  return m?.[1] ?? '#000000'
}

const dist = (a: string, b: string): number => {
  const p = (h: string): number[] => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
  const x = p(a)
  const y = p(b)

  return Math.max(...x.map((v, i) => Math.abs(v - (y[i] ?? 0))))
}

// ---------------------------------------------------------------- AC1 / AC2: the sky

test('AC1: clear at 0..30, clouds build, rain begins, thunderstorm by 85', () => {
  const rain = (l: number): number => elementsWith(scene(l), 'rn').length
  const clouds = (l: number): number => elementsWith(dayHalf(scene(l)), 'dr').length
  const glow = (l: number): number => elementsWith(scene(l), 'gl').length
  const bolt = (l: number): number => elementsWith(scene(l), 'bo').length

  for (const l of [0, 10, 20, 30]) {
    expect(rain(l)).toBe(0)
    expect(glow(l)).toBe(0)
    expect(bolt(l)).toBe(0)
  }

  let last = 0

  for (let l = 0; l <= 100; l++) {
    expect(clouds(l)).toBeGreaterThanOrEqual(last)
    last = clouds(l)
  }

  expect(clouds(90)).toBeGreaterThan(clouds(10))
  expect(rain(40)).toBe(0)
  expect(rain(65)).toBeGreaterThan(0)
  expect(glow(90)).toBeGreaterThan(0)
  expect(bolt(90)).toBeGreaterThan(0)
  // The bolt is "only near the top of the range".
  expect(bolt(70)).toBe(0)
})

test('AC1: the sky darkens as the level rises (day sky, 30 up to 100)', () => {
  let last = Infinity

  for (let l = 30; l <= 100; l++) {
    const lum = luminance(skyTop(scene(l)))

    // Interpolation in sRGB may wobble a hair between stops; no visible brightening.
    expect(lum).toBeLessThanOrEqual(last + 0.005)
    last = lum
  }

  expect(luminance(skyTop(scene(100)))).toBeLessThan(luminance(skyTop(scene(0))))
})

test('AC2: no hard switch between named stages: neighbouring levels look nearly the same', () => {
  for (let l = 0; l < 100; l++) {
    const a = scene(l)
    const b = scene(l + 1)

    expect(dist(skyTop(a), skyTop(b))).toBeLessThanOrEqual(8)

    // Every rain rectangle fades in and out on its opacity, not by a jump.
    const ra = elementsWith(a, 'rn').map(opacityOf)
    const rb = elementsWith(b, 'rn').map(opacityOf)

    if (ra.length > 0 && ra.length === rb.length) {
      ra.forEach((o, i) => expect(Math.abs((o ?? 0) - (rb[i] ?? 0))).toBeLessThan(0.04))
    }
  }

  // And across the three band edges in particular.
  for (const edge of [29, 54, 84]) {
    expect(dist(skyTop(scene(edge)), skyTop(scene(edge + 1)))).toBeLessThanOrEqual(8)
  }
})

test('AC2 / outside-the-box: a settle holds the old and the new look, the old one fading out', () => {
  const settling = scene(60, 30)

  // Both looks, day and night: ids prefixed `dn`/`do` and `nn`/`no`.
  for (const p of ['dn', 'do', 'nn', 'no']) {
    expect(settling).toContain(`id="${p}k"`)
  }

  expect(elementsWith(settling, 'fo')).toHaveLength(2)
  // Not settling: the new look alone.
  const steady = scene(60, 60)

  expect(steady).not.toContain('id="dok"')
  expect(elementsWith(steady, 'fo')).toHaveLength(0)
})

test('outside-the-box: reduced-motion rest state is the finished picture at the NEW level', () => {
  const svg = scene(60, 30)

  // The old layer rests at opacity 0 and the animation runs it from visible.
  for (const tag of elementsWith(svg, 'fo')) {
    expect(opacityOf(tag)).toBe(0)
  }

  expect(keyframes(svg).fo).toEqual([{ at: 0, opacity: 1 }])
  // Every animated element carries `m`, which the reduced-motion rule strips.
  expect(svg).toContain('@media (prefers-reduced-motion:reduce){.m{animation:none!important}}')

  for (const cls of ['dr', 'rn', 'gl', 'bo', 'tw', 'sh', 'o1', 'o2', 'o3', 'rb', 'fo', 'fc']) {
    for (const tag of elementsWith(scene(92, 40, true), cls)) {
      expect(tag).toMatch(/class="[^"]*\bm\b/)
    }
  }

  // The new look has the new level's gradient; the old look's is only in the hidden layer.
  const old = dayHalf(svg).slice(dayHalf(svg).indexOf('<g class="fo m"'))

  expect(old).toContain('id="dok"')
  expect(dayHalf(svg).slice(0, dayHalf(svg).indexOf('<g class="fo m"'))).not.toContain('id="dok"')
})

test('AC10 / outside-the-box: the clearing moment rests invisible, and shows the new level alone', () => {
  const svg = scene(20, 92, true)

  for (const cls of ['fc', 'rb', 'o2']) {
    const tags = elementsWith(svg, cls)

    expect(tags.length).toBeGreaterThan(0)
    tags.forEach(t => expect(opacityOf(t)).toBe(0))
  }

  // The storm's thinning rain rests at 0 too.
  elementsWith(svg, 'o3').forEach(t => expect(opacityOf(t)).toBe(0))
  // No clearing effect in a plain scene.
  for (const cls of ['fc', 'rb', 'o1', 'o2', 'o3']) {
    expect(elementsWith(scene(20, 20), cls)).toHaveLength(0)
  }
})

// DEFECT (see report): while `isClearing` is set, `look()` forces sunO = 1 and draws the sun at
// full opacity with a static glow (o1 rests at .55), whatever the new level is. At rest (reduced
// motion, or any time after the clearing played and before the next different reading) a
// compaction down to 60% shows a bright sun under the clouds that level 60 never has.
test('DEFECT: the clearing rest state shows no more sun than the new level would have', () => {
  const sun = (half: string): number => {
    const m = /<g opacity="([\d.]+)"><circle[^>]*r="210"/.exec(half)

    return m === null ? 0 : Number(m[1])
  }

  for (const level of [55, 70, 80, 90, 100]) {
    const plain = dayHalf(scene(level, level))
    const clearing = dayHalf(scene(level, 100, true))

    // The clearing's sun rests at full opacity; the plain level's is as faint as its clouds allow.
    expect(sun(clearing), `sun at level ${level}`).toBeLessThanOrEqual(sun(plain) + 0.02)
    // The one-shot halo (o1) rests at its base opacity .55: it is static when motion is reduced.
    expect(elementsWith(clearing, 'o1').every(t => opacityOf(t) === 0), `halo at level ${level}`).toBe(true)
  }
})

// ---------------------------------------------------------------- AC3: readout

test('AC3: the hint line shows an icon and the whole percent, on every surface that draws it', async ($, on) => {
  rig(on, { percent: 12 })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const cases: [number, string][] = [
    [12, '☀ 12% context'],
    [29, '☀ 29% context'],
    [30, '⛅ 30% context'],
    [71, '🌧 71% context'],
    [91, '⛈ 91% context'],
  ]

  for (const [p, text] of cases) {
    await $.session.measure(measure(p))

    for (const surface of ['terminal', 'desktop', 'mobile'] as const) {
      const ui = await $.ui.mount({ ...hintProps({ hint: '' }), surface })
      const shown = (await ui.find({ type: 'Text' }))?.text

      expect(shown).toContain(text)
      await ui.unmount()
    }
  }
})

test('AC3: readout on desktop/mobile: first unless working, then the app line; empty hint is the readout only', async ($, on) => {
  rig(on, { percent: 87 })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const hintOf = async (surface: 'desktop' | 'mobile', props: Parameters<typeof hintProps>[0]): Promise<string> => {
    const ui = await $.ui.mount({ ...hintProps(props), surface })
    const t = (await ui.find({ type: 'Text' }))?.text ?? ''

    await ui.unmount()

    return t
  }

  for (const surface of ['desktop', 'mobile'] as const) {
    expect(await hintOf(surface, { hint: 'Enter to send' })).toBe('hint=[⛈ 87% context · Enter to send] tail=[]')
    expect(await hintOf(surface, { hint: 'esc to interrupt', isWorking: true })).toBe(
      'hint=[esc to interrupt · ⛈ 87% context] tail=[]',
    )
    expect(await hintOf(surface, { hint: '' })).toBe('hint=[⛈ 87% context] tail=[]')
    expect(await hintOf(surface, { hint: '   ' })).toBe('hint=[⛈ 87% context] tail=[]')
    expect(await hintOf(surface, { hint: '', isWorking: true })).toBe('hint=[⛈ 87% context] tail=[]')
  }
})

test('AC3 / outside-the-box: the terminal keeps the engine line and adds the readout as `tail`', async ($, on) => {
  rig(on, { percent: 87 })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const a = await $.ui.mount({ ...hintProps({ hint: 'Enter to send' }), surface: 'terminal' })

  expect((await a.find({ type: 'Text' }))?.text).toBe('hint=[Enter to send] tail=[⛈ 87% context]')
  await a.unmount()

  const b = await $.ui.mount({ ...hintProps({ hint: 'x', tail: 'mine' }), surface: 'terminal' })

  expect((await b.find({ type: 'Text' }))?.text).toBe('hint=[x] tail=[mine · ⛈ 87% context]')
  await b.unmount()
})

test('outside-the-box: no reading yet is a clear sky and the readout says so', async ($, on) => {
  rig(on) // usage has no percent
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const ui = await $.ui.mount({ ...hintProps({ hint: '' }), surface: 'desktop' })

  expect((await ui.find({ type: 'Text' }))?.text).toBe('hint=[☀ no reading yet] tail=[]')
  await ui.unmount()

  const sky = await $.ui.mount({ ...BACKDROP, surface: 'desktop' })
  const svg = String(propsOf<{ source: string }>(await sky.drawn()).source)

  expect(svg).toContain('aria-label="The sky: clear"')
  expect(elementsWith(svg, 'rn')).toHaveLength(0)
  await sky.unmount()
})

// ---------------------------------------------------------------- AC4 / AC5: colours

test('AC4: every step paints (no "Desktop won\'t paint" line) and warms to cool grey', () => {
  for (let step = 0; step < STEPS; step++) {
    const { problems, theme } = colorsOfStep(step)

    expect(problems.filter(p => /won't paint/i.test(p))).toEqual([])
    expect(theme.inputs).toBeDefined()
  }

  // Warm to cool: the red channel falls relative to blue on the light surface as the step rises.
  const warmth = (step: number): number => {
    const hex = (colorsOfStep(step).theme as { inputs: { light: Record<string, string> } }).inputs.light['gray-20'] ?? '#000000'

    return parseInt(hex.slice(1, 3), 16) - parseInt(hex.slice(5, 7), 16)
  }

  expect(warmth(0)).toBeGreaterThan(warmth(STEPS - 1))
  expect(warmth(STEPS - 1)).toBeLessThanOrEqual(0)
})

test('AC4: the colour step follows the level, in both modes', () => {
  const sets = (step: number): string => JSON.stringify(colorsOfStep(step).theme)

  expect(new Set(Array.from({ length: STEPS }, (_, s) => sets(s))).size).toBe(STEPS)
  expect(colorsOfStep(0).theme).toMatchObject({ inputs: { light: expect.anything(), dark: expect.anything() } })
})

test('AC5: text-primary is at least 7:1 on the surfaces at every step, in both modes', () => {
  for (let step = 0; step < STEPS; step++) {
    const c = textContrast(step)

    expect(c.light).toBeGreaterThanOrEqual(7)
    expect(c.dark).toBeGreaterThanOrEqual(7)

    // And on what actually gets sent: the darkest light-mode text on its surfaces, the lightest
    // dark-mode text on its.
    const inputs = (colorsOfStep(step).theme as { inputs: { light: Record<string, string>; dark: Record<string, string> } }).inputs

    for (const s of ['gray-0', 'gray-10', 'gray-20']) {
      expect(contrast(inputs.light['gray-900'] ?? '#000000', inputs.light[s] ?? '#000000')).toBeGreaterThanOrEqual(7)
    }

    for (const s of ['gray-800', 'gray-850', 'gray-900']) {
      expect(contrast(inputs.dark['gray-0'] ?? '#000000', inputs.dark[s] ?? '#000000')).toBeGreaterThanOrEqual(7)
    }
  }
})

test('AC5: makeColors reports no text-primary problem on the surfaces themselves', () => {
  for (let step = 0; step < STEPS; step++) {
    const bad = colorsOfStep(step).problems.filter(p => /^text-primary on surface/.test(p))

    expect(bad).toEqual([])
  }
})

// ---------------------------------------------------------------- AC6: day and night

test('AC6: one document holds the day and the night sky, shown by the colour-scheme query', () => {
  const svg = scene(70)

  expect(svg).toContain('@media (prefers-color-scheme:dark){.dy{display:none}.ni{display:inline}}')
  expect(svg).toContain('.ni{display:none}')
  expect(dayHalf(svg)).toContain('fill="#fff6d2"') // the sun
  expect(nightHalf(svg)).not.toContain('fill="#fff6d2"')
  // The same weather at night: the clear-night sky has a moon and stars, the storm none.
  expect(nightHalf(scene(5))).toContain('fill="#f7f4e4"') // the moon (v0.2: brighter, AC15)
  expect(nightHalf(scene(5))).toContain('class="tw m"') // twinkling stars
  expect(nightHalf(scene(100))).not.toContain('class="tw m"')
  // Night is darker than day at every level.
  for (const l of [0, 40, 80, 100]) {
    const s = scene(l)
    const night = /<linearGradient id="nnk"[^>]*><stop offset="0" stop-color="(#[0-9a-f]{6})"/.exec(s)?.[1] ?? '#ffffff'

    expect(luminance(night)).toBeLessThan(luminance(skyTop(s)))
  }
  // Storm at night still has rain, glow and bolt.
  expect(elementsWith(nightHalf(scene(95)), 'rn').length).toBeGreaterThan(0)
  expect(elementsWith(nightHalf(scene(95)), 'bo').length).toBeGreaterThan(0)
})

// ---------------------------------------------------------------- AC7 / AC8: sound

test('AC7: ambience is one of four presets by band; quiet gains', () => {
  expect([0, 29, 30, 54, 55, 84, 85, 100].map(presetOf)).toEqual([0, 0, 1, 1, 2, 2, 3, 3])

  for (const l of [0, 40, 70, 95]) {
    const amb = soundFor(l).ambience as unknown as { layers: { gain: number }[] }
    const total = amb.layers.reduce((a, x) => a + x.gain, 0)

    // "quiet enough to work beside": no preset sums above 0.5 of full scale.
    expect(total).toBeLessThanOrEqual(0.5)
    amb.layers.forEach(x => expect(x.gain).toBeLessThanOrEqual(0.25))
  }

  // Thunder only in the storm preset.
  const hasThunder = (l: number): boolean =>
    (soundFor(l).ambience as unknown as { layers: { scatter?: number; release?: number }[] }).layers.some(x => (x.release ?? 0) > 1)

  expect(hasThunder(40)).toBe(false)
  expect(hasThunder(70)).toBe(false)
  expect(hasThunder(90)).toBe(true)
})

test('AC8: soft cues on send, done and compaction, at every level', () => {
  for (let l = 0; l <= 100; l++) {
    const { cues } = soundFor(l)

    expect(cues?.send).toBeDefined()
    expect(cues?.done).toBeDefined()
    expect(cues?.compact).toBeDefined()

    for (const cue of [cues?.send, cues?.done, cues?.compact]) {
      for (const layer of cue?.layers ?? []) {
        expect((layer as { gain?: number }).gain ?? 0).toBeLessThanOrEqual(0.3)
      }
    }
  }
})

// ---------------------------------------------------------------- AC9: /weather

test('AC9: /weather alone shows the level and the sound setting', async ($, on) => {
  rig(on, { percent: 71 })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  expect((await $.command.run(run(''))).text).toBe('Context 71%, rain. Sound is on.')
  expect((await $.command.run(run('   '))).text).toBe('Context 71%, rain. Sound is on.')
})

test('AC9: /weather sound off removes every theme sound, on restores it', async ($, on) => {
  const r = rig(on, { percent: 90 })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(r.sets[0]?.sound).toBeDefined()

  await $.command.run(run('sound off'))
  expect(r.sets.at(-1)?.sound).toBeUndefined()
  // Later readings keep it silent, in every band.
  for (const p of [10, 40, 70, 95]) {
    await $.session.measure(measure(p))
    expect(r.sets.at(-1)?.sound).toBeUndefined()
  }

  await $.command.run(run('sound on'))
  expect(r.sets.at(-1)?.sound).toBeDefined()
  expect(r.sets.at(-1)?.backdrop).toEqual({ scene: 'sky' })
})

test('AC9: the choice survives a new session (store seeded with "off")', async ($, on) => {
  const r = rig(on, { percent: 50, store: { sound: 'off' } })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  expect(r.sets).toHaveLength(1)
  expect(r.sets[0]?.sound).toBeUndefined()
  expect((await $.command.run(run(''))).text).toBe('Context 50%, clouds building. Sound is off.')
})

test('AC9: the choice is kept in the store across fresh sessions both ways', async ($, on) => {
  rig(on, { percent: 50 })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.command.run(run('sound off'))
  // A fresh session reads the choice back from the store alone.
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect((await $.command.run(run(''))).text).toContain('Sound is off.')
  await $.command.run(run('sound on'))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect((await $.command.run(run(''))).text).toContain('Sound is on.')
})

// ---------------------------------------------------------------- AC10: compaction

test('AC10: a compaction plays the clearing and settles at the new level (no later reading needed)', async ($, on) => {
  rig(on, { percent: 92, compact: { messages: [{ role: 'user', text: 's', toolUses: [] }], tokensAfter: 30000 } })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.session.compact({ trigger: 'manual', messages: [{ role: 'user', text: 'hi', toolUses: [] }] })

  const ui = await $.ui.mount({ ...BACKDROP, surface: 'desktop' })
  const svg = String(propsOf<{ source: string }>(await ui.drawn()).source)

  expect(elementsWith(svg, 'rb').length).toBeGreaterThan(0)
  expect(elementsWith(svg, 'fc').length).toBeGreaterThan(0)
  // New level 15 (30000 of 200000): no rain left in the new look, apart from the
  // storm's rain thinning out inside its fading `o3` group.
  const newLook = dayHalf(svg).slice(0, dayHalf(svg).indexOf('<g class="fc m"')).replace(/<g class="o3 m"[^>]*>.*?<\/g>/g, '')

  expect(elementsWith(newLook, 'rn')).toHaveLength(0)
  await ui.unmount()
  expect((await $.command.run(run(''))).text).toBe('Context 15%, clear. Sound is on.')
})

test('AC10: a drop of 20+ points between readings (/clear) plays the clearing; under 20 does not', async ($, on) => {
  const r = rig(on, { percent: 90 })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const clearing = async (): Promise<boolean> => {
    const ui = await $.ui.mount({ ...BACKDROP, surface: 'desktop' })
    const svg = String(propsOf<{ source: string }>(await ui.drawn()).source)

    await ui.unmount()

    return elementsWith(svg, 'fc').length > 0
  }

  await $.session.measure(measure(71)) // exactly 19
  expect(await clearing()).toBe(false)
  await $.session.measure(measure(51)) // exactly 20
  expect(await clearing()).toBe(true)
  await $.session.measure(measure(52)) // a reading while it plays doesn't cut it short
  expect(await clearing()).toBe(true)
  r.advance?.(MOMENT_MS) // once played, a redraw draws the sky at rest
  expect(await clearing()).toBe(false)
  await $.session.measure(measure(0)) // /clear
  expect(await clearing()).toBe(true)
})

// ---------------------------------------------------------------- AC11: flash safety

test('AC11: nothing in the scene flashes more than 3 times a second', () => {
  for (const svg of [scene(100), scene(92, 40, true), scene(0, 100, true)]) {
    const css = /<style>([\s\S]*?)<\/style>/.exec(svg)?.[1] ?? ''
    const frames = keyframes(svg)
    // Every animation's shortest duration: the stylesheet's, or a style attribute's override.
    const durations = new Map<string, number>()

    for (const m of css.matchAll(/\.(\w+)\{animation:(\w+) ([\d.]+)s/g)) {
      durations.set(m[2] ?? '', Number(m[3]))
    }

    for (const m of svg.matchAll(/class="([^"]*)" [^>]*style="[^"]*animation-duration:([\d.,s]+)/g)) {
      const cls = (m[1] ?? '').split(/\s+/)[0] ?? ''
      const ds = (m[2] ?? '').split(',').map(x => parseFloat(x))
      const cur = durations.get(cls)

      durations.set(cls, Math.min(cur ?? Infinity, ...ds))
    }

    // Guard against a vacuous pass: the parser must have found the animations.
    expect(durations.size).toBeGreaterThanOrEqual(5)
    expect(Object.keys(frames).length).toBeGreaterThanOrEqual(6)

    // No period under 0.34 s anywhere (3 Hz).
    for (const [name, d] of durations) {
      expect(d, `${name} period`).toBeGreaterThanOrEqual(0.34)
    }

    for (const [name, fr] of Object.entries(frames)) {
      const d = durations.get(name) ?? [...durations].find(([k]) => k === name)?.[1]

      if (d === undefined) {
        continue
      }

      expect(pulses(fr) / d, `${name} pulses per second`).toBeLessThanOrEqual(3)
    }
  }
})

test('AC11: a lightning bolt is one slow pulse per cycle and its glow fades slowly', () => {
  const fr = keyframes(scene(95))

  expect(pulses(fr.bo ?? [])).toBe(1)
  // A bolt: up to full in at least 0.5 s of its 20 s cycle (3% = 0.6 s), down over at least 1 s.
  const up = (fr.bo?.find(f => f.opacity === 1)?.at ?? 0) / 100 * 20
  const peakAt = fr.bo?.find(f => f.opacity === 1)?.at ?? 0
  const downTo = fr.bo?.find(f => f.at > peakAt && f.opacity === 0)?.at ?? 0

  expect(up).toBeGreaterThanOrEqual(0.5)
  expect(((downTo - peakAt) / 100) * 20).toBeGreaterThanOrEqual(1)
  // The in-cloud glow: first rise takes at least 0.5 s of its 11 s cycle.
  const glowUp = ((fr.gl?.find(f => f.opacity === 1)?.at ?? 0) / 100) * 11

  expect(glowUp).toBeGreaterThanOrEqual(0.5)
  // Bolt rests invisible so a reduced-motion still picture has no lightning.
  for (const t of [...elementsWith(scene(95), 'bo'), ...elementsWith(scene(95), 'gl')]) {
    expect(opacityOf(t)).toBe(0)
  }
})

test('AC11 / outside-the-box: rain is low contrast and one animated pattern per layer', () => {
  const svg = scene(100)

  for (const tag of elementsWith(svg, 'rn')) {
    expect(opacityOf(tag) ?? 1).toBeLessThanOrEqual(0.35)
  }

  // Rain is `<pattern>` fills, not hundreds of drops.
  expect((svg.match(/<pattern /g) ?? []).length).toBeLessThanOrEqual(4)
  expect((svg.match(/<line /g) ?? []).length).toBe(0)
})

// ---------------------------------------------------------------- AC12: limits

test('AC12: every level, day and night, steady and settling, stays inside the limits', () => {
  const bad = /<image|CDATA|<!DOCTYPE|<\?|@import|@font-face|data:|<script|<foreignObject|<!--|javascript:|\bon[a-z]+=/i
  const levels = Array.from({ length: 101 }, (_, i) => i)
  const bands = [0, 29, 30, 54, 55, 84, 85, 100]
  let max = 0

  const check = (svg: string): void => {
    max = Math.max(max, svg.length)
    expect(svg.length).toBeLessThan(55000)
    expect(svg).not.toMatch(bad)
    expect(svg).not.toContain('--')
    expect(svg).not.toMatch(/\bhref="(?!#)/)
    expect(svg).not.toMatch(/xlink:href="(?!#)/)
    expect(svg).not.toMatch(/url\((?!#)/)
  }

  for (const l of levels) {
    check(scene(l))
    check(scene(l, l, true))
  }

  for (const a of bands) {
    for (const b of bands) {
      check(scene(a, b))
      check(scene(a, b, true))
    }
  }

  // Leave a margin: the limit is "well under ~55,000".
  expect(max).toBeLessThan(45000)
})

test('AC12: attributes are quoted, tags balance, ids are unique and every reference resolves', () => {
  for (const svg of [scene(0), scene(45, 80), scene(95, 10, true), scene(12, 100, true)]) {
    const body = svg.replace(/<style>[\s\S]*?<\/style>/, '')
    const stack: string[] = []

    for (const m of body.matchAll(/<(\/?)([a-zA-Z]+)([^>]*?)(\/?)>/g)) {
      const [, close, name, attrs, selfClose] = m

      if (close === '/') {
        expect(stack.pop()).toBe(name)
      } else {
        // every attribute is name="value"
        expect((attrs ?? '').replace(/\s[\w:-]+="[^"]*"/g, '').trim()).toBe('')

        if (selfClose !== '/') {
          stack.push(name ?? '')
        }
      }
    }

    expect(stack).toEqual([])

    const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map(m => m[1] ?? '')

    expect(new Set(ids).size).toBe(ids.length)

    for (const m of svg.matchAll(/url\(#([\w-]+)\)|href="#([\w-]+)"/g)) {
      expect(ids).toContain(m[1] ?? m[2])
    }
  }
})

// ---------------------------------------------------------------- hooks: the real path

test('outside-the-box: no throttle: a reading moving the level by 1 is drawn at once', async ($, on) => {
  rig(on, { percent: 40 })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.session.measure(measure(41))

  const ui = await $.ui.mount({ ...BACKDROP, surface: 'desktop' })
  const svg = String(propsOf<{ source: string }>(await ui.drawn()).source)

  expect(svg).toContain('The sky: clouds building')
  expect(elementsWith(svg, 'fo')).toHaveLength(2)
  await ui.unmount()
  expect((await $.command.run(run(''))).text).toContain('Context 41%')
})

test('a reading whose `changed` leaves out context is ignored', async ($, on) => {
  const r = rig(on, { percent: 10 })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.session.measure(measure(95, ['cost']))
  expect((await $.command.run(run(''))).text).toBe('Context 10%, clear. Sound is on.')
  expect(r.sets).toHaveLength(1)
})

test('presets: ambience set only when the band changes, so a playing ambience is not restarted', async ($, on) => {
  const r = rig(on, { percent: 31 })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  for (let p = 32; p <= 54; p++) {
    await $.session.measure(measure(p))
  }

  // Colour steps still move (about every 11 points), but the ambience object is the same one.
  const amb = r.sets.map(s => JSON.stringify(s.sound?.ambience))

  expect(new Set(amb).size).toBe(1)
  expect(bandOf(54)).toBe('clouds')
})
