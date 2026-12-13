import { expect, test } from 'claude-code/testing'

import { applyCompaction, applyReading, bandOf, describe, fillAfter, INITIAL, isMoment, MOMENT_MS, overheadOf, readout } from './level.js'
import { colorsOfStep, STEPS, textContrast } from './palette.js'
import { buildScene } from './scene.js'
import { presetOf, soundFor } from './sound.js'

test('bands, icons and readout copy follow the spec', () => {
  expect([0, 29, 30, 54, 55, 84, 85, 100].map(bandOf)).toEqual([
    'clear', 'clear', 'clouds', 'clouds', 'rain', 'rain', 'storm', 'storm',
  ])
  expect(readout({ level: 87, hasReading: true })).toBe('⛈ 87% context')
  expect(readout({ level: 12, hasReading: true })).toBe('☀ 12% context')
  expect(readout({ level: 0, hasReading: false })).toBe('☀ no reading yet')
  expect(describe({ level: 0, hasReading: false }, true)).toContain('clear')
  expect(describe({ level: 5, hasReading: true }, true, true)).toBe('Context 5%, clear. Sound is on, but this build did not take it, so the theme stays silent.')
  expect(describe({ level: 5, hasReading: true }, false, true)).toBe('Context 5%, clear. Sound is off.')
})

test('readings: absent changes nothing, a drop of 20+ clears, a compaction always clears', () => {
  const high = applyReading(INITIAL, 90)

  expect(high.level).toBe(90)
  expect(high.isClearing).toBe(false)
  expect(applyReading(high, 75).isClearing).toBe(false)
  expect(applyReading(high, 70).isClearing).toBe(true)
  expect(applyReading(INITIAL, undefined)).toBe(INITIAL)
  expect(applyReading(high, undefined)).toBe(high)
  expect(applyReading(high, 90)).toBe(high)
  expect(applyCompaction(high, 25)).toMatchObject({ level: 25, prev: 90, isClearing: true })
  expect(applyCompaction(high, undefined)).toMatchObject({ level: 90, isClearing: true })
})

test('applyReading: no usable reading or an unchanged one returns the same object', () => {
  const read = applyReading(INITIAL, 40)

  for (const w of [INITIAL, read]) {
    expect(applyReading(w, undefined)).toBe(w)
    expect(applyReading(w, null)).toBe(w)
    expect(applyReading(w, NaN)).toBe(w)
  }
  expect(applyReading(read, read.level)).toBe(read)
})

test('applyReading: a first reading, even 0, marks hasReading and starts at that level', () => {
  for (const percent of [0, 35]) {
    expect(applyReading(INITIAL, percent, 777)).toMatchObject({
      level: percent, prev: INITIAL.level, hasReading: true, isClearing: false, since: 777,
    })
  }
  expect(applyReading(INITIAL, 0, 777)).not.toBe(INITIAL)
})

test('a clearing plays for MOMENT_MS; a reading inside it corrects the level and keeps it', () => {
  const t = 5_000_000
  const cleared = applyCompaction(applyReading(INITIAL, 92, 0), 15, t)

  expect(isMoment(cleared, t + MOMENT_MS - 1)).toBe(true)
  expect(isMoment(cleared, t + MOMENT_MS)).toBe(false)
  expect(applyReading(cleared, 19, t + 1000)).toMatchObject({ level: 19, prev: 92, isClearing: true, since: t })
  // After it has played, a reading starts an ordinary settle.
  expect(applyReading(cleared, 19, t + MOMENT_MS)).toMatchObject({ level: 19, prev: 15, isClearing: false, since: t + MOMENT_MS })
})

test('every colour step paints in both modes and keeps text readable', () => {
  for (let step = 0; step < STEPS; step++) {
    const { problems } = colorsOfStep(step)

    expect(problems.filter(line => line.startsWith("Desktop won't paint"))).toEqual([])
    expect(textContrast(step).light).toBeGreaterThanOrEqual(7)
    expect(textContrast(step).dark).toBeGreaterThanOrEqual(7)
  }
})

test('the scene is pure vector, well under the length limit, and rests clean', () => {
  const alt = 'The sky'
  const cases = [
    { level: 0, prev: 0 }, { level: 45, prev: 45 }, { level: 70, prev: 70 }, { level: 92, prev: 92 },
    { level: 100, prev: 0 }, { level: 28, prev: 92, isClearing: true },
  ]

  for (const c of cases) {
    const svg = buildScene({ ...c, alt })

    expect(svg.length).toBeLessThan(55000)
    expect(svg).not.toMatch(/<image|CDATA|<!DOCTYPE|<\?|@import|@font-face|data:|\\/)
    expect(svg).not.toMatch(/ [a-z-]+=[^"\s]/)
    expect(svg).not.toMatch(/href="(?!#)/)
  }
})

test('sound: four presets that change only at band edges, cues follow the weather', () => {
  expect([0, 29, 30, 54, 55, 84, 85, 100].map(presetOf)).toEqual([0, 0, 1, 1, 2, 2, 3, 3])
  expect(JSON.stringify(soundFor(10).ambience)).toBe(JSON.stringify(soundFor(29).ambience))
  expect(JSON.stringify(soundFor(29).ambience)).not.toBe(JSON.stringify(soundFor(30).ambience))
  expect(JSON.stringify(soundFor(40).cues?.send)).not.toBe(JSON.stringify(soundFor(60).cues?.send))
  expect(JSON.stringify(soundFor(80).cues?.done)).not.toBe(JSON.stringify(soundFor(90).cues?.done))
  expect(soundFor(10).cues?.compact).toBeDefined()
})

test('presetOf is a valid, non-decreasing preset for every level', () => {
  const levels = Array.from({ length: 121 }, (_, i) => i - 10)

  for (const l of levels) {
    expect(presetOf(l)).not.toBe(-1)
  }

  const presets = Array.from({ length: 101 }, (_, i) => presetOf(i))

  expect(presets.every((p, i) => p >= 0 && p <= 3 && (i === 0 || p >= presets[i - 1]!))).toBe(true)
})

test('fillAfter: tokens over window as a percent, undefined when either is unusable', () => {
  expect(fillAfter(30000, 200000)).toBe(15)
  expect(fillAfter(undefined, 200000)).toBeUndefined()
  expect(fillAfter(30000, 0)).toBeUndefined()
  expect(fillAfter(30000, NaN)).toBeUndefined()
  expect(fillAfter(30000, Infinity)).toBeUndefined()
  expect(fillAfter(0, 200000)).toBe(0)
})

test('overheadOf: used rows summed, messages/free/buffer/deferred excluded, bad numbers ignored', () => {
  const row = (id: string, tokens: number, kind: string) => ({ id, tokens, kind })

  expect(
    overheadOf({
      categories: [
        row('system_prompt', 8000, 'used'),
        row('system_tools', 12000, 'used'),
        row('messages', 30000, 'used'),
        row('free_space', 100000, 'free'),
        row('autocompact_buffer', 33000, 'buffer'),
        row('mcp_tools_deferred', 5000, 'deferred'),
        row('skills', NaN, 'used'),
        row('memory_files', -400, 'used'),
      ],
    }),
  ).toBe(20000)
  expect(overheadOf(undefined)).toBe(0)
  expect(overheadOf({})).toBe(0)
  expect(overheadOf({ categories: 'nope' })).toBe(0)
})

test('overheadOf: a used row with no id counts nothing, so the messages row is never added after a compaction', () => {
  // A remote engine can send rows without ids: the Messages row can then not be told apart.
  expect(
    overheadOf({
      categories: [
        { tokens: 8000, kind: 'used' },
        { tokens: 150000, kind: 'used' },
        { tokens: 42000, kind: 'free' },
      ],
    }),
  ).toBe(0)
  expect(
    overheadOf({
      categories: [
        { id: 'system_prompt', tokens: 8000, kind: 'used' },
        { tokens: 150000, kind: 'used' },
      ],
    }),
  ).toBe(0)
  // A free row with no id is not in the window, so it does not stop the count.
  expect(
    overheadOf({
      categories: [
        { id: 'system_prompt', tokens: 8000, kind: 'used' },
        { id: 'messages', tokens: 150000, kind: 'used' },
        { tokens: 42000, kind: 'free' },
      ],
    }),
  ).toBe(8000)
})

// FNV-1a over the string, as 8 hex digits.
const digest = (t: string): string => {
  let h = 0x811c9dc5

  for (let i = 0; i < t.length; i++) {
    h = Math.imul(h ^ t.charCodeAt(i), 0x01000193)
  }

  return (h >>> 0).toString(16).padStart(8, '0')
}

test('buildScene output is pinned for every level, at rest, settling and clearing', () => {
  const got: string[] = []

  for (let level = 0; level <= 100; level += 5) {
    const states = [
      { level, prev: level },
      { level, prev: 0 },
      { level, prev: 100 },
      { level, prev: 92, isClearing: true },
    ]

    for (const st of states) {
      got.push(digest(buildScene({ ...st, alt: 'sky' })))
    }
  }

  expect(got.length).toBe(84)
  expect(got).toEqual(SCENE_DIGESTS)
})

const SCENE_DIGESTS: string[] = [
  '865cb4ec', '865cb4ec', 'f5ff8d8f', '6b80e042', 'dd78c541', 'ff8edf16', '70b47528', 'dc275af3',
  'dba8cea9', '454f42a0', '45d7ea3a', '4d5a4d8f', '49e33086', '79810f7f', '187d55e3', 'd69eb882',
  'ce30315c', '47d64c2b', '12c6d40f', '7652e3a2', '9a557591', 'c35f73ee', '32b3a61c', '9528f835',
  'e12ef7af', '4decd04c', '1fe4b75a', 'f90d6aa9', '50901880', 'ad74b907', '22abf86f', '166167ec',
  'aeea06bf', '0162e2b4', '0797c21e', '127cbe65', 'e657874f', '5343762a', '2bc20e50', '5f81427f',
  '4e6e965e', 'aba28063', '24b7a72b', 'ee038002', '646abe2e', '89ee8d27', '11edad67', '12aacb5a',
  'fa802edd', 'a11d644e', '4202df5c', 'e27b86eb', '0f4d25fc', 'e4c7215f', '4874278b', '2ada9fa6',
  '95f717c6', '32b0097f', 'c4c93cbb', 'cdc3df58', '89a95842', '58b356cd', '5404b3e9', 'e051f1c4',
  'e0e8fac6', 'fd3bb8ef', '92791bd3', '269523de', 'c935df59', '69084490', '1181f39a', '55c46231',
  '6833d039', '9e74b736', 'd1825d94', '5f1ee9fd', '64342ed7', '3a86b982', 'e814374c', 'f30432f5',
  'bfe8a2a8', '56625d2f', 'bfe8a2a8', 'f04f4aee',
]
