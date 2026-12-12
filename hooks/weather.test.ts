import { expect, test } from 'claude-code/testing'

import { applyCompaction, applyReading, bandOf, describe, INITIAL, isMoment, MOMENT_MS, readout } from './level.js'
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
