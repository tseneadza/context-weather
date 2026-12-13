import { expect, test } from 'claude-code/testing'

import { notSavedReply, READ_FAILED, parseWeather, savedForNextReply, soundReply, USAGE } from './command.js'

test('parseWeather reads status, exactly `sound on|off`, and everything else as usage', () => {
  expect(parseWeather('')).toEqual({ kind: 'status' })
  expect(parseWeather('  ')).toEqual({ kind: 'status' })
  expect(parseWeather('SOUND  Off ')).toEqual({ kind: 'sound', choice: 'off' })
  expect(parseWeather('sound on')).toEqual({ kind: 'sound', choice: 'on' })
  expect(parseWeather('sound on now')).toEqual({ kind: 'usage' })
  expect(parseWeather('sound')).toEqual({ kind: 'usage' })
  expect(parseWeather('volume off')).toEqual({ kind: 'usage' })
})

test('the sound replies are the four exact lines, and the not-saved and usage lines too', () => {
  expect(soundReply('off', undefined)).toBe('Weather sound is off from now on, but this build did not take the change yet, so the sound already playing may continue.')
  expect(soundReply('off', true)).toBe('Weather sound is off. Cues and ambience are silent.')
  expect(soundReply('off', false)).toBe('Weather sound is off. Cues and ambience are silent.')
  expect(soundReply('on', true)).toBe('Weather sound is on. Press the speaker to hear it.')
  expect(soundReply('on', false)).toBe('Weather sound is on, but this build did not take it, so the theme stays silent.')
  expect(soundReply('on', undefined)).toBe('Weather sound is on, but this build did not take it, so the theme stays silent.')
  expect(soundReply('on', true, true)).toBe('Weather sound is on. Press the speaker to hear it.')
  expect(soundReply('on', true, false)).toBe('Weather sound is on. It plays in the Claude desktop app; the terminal has no sound.')
  expect(soundReply('off', true, false)).toBe('Weather sound is off. Cues and ambience are silent.')
  expect(soundReply('on', false, false)).toBe('Weather sound is on, but this build did not take it, so the theme stays silent.')
  expect(notSavedReply('on')).toBe('Weather sound could not be saved, so it stays as it was. Try /weather sound on again.')
  expect(USAGE).toBe('Usage: /weather, /weather sound on, /weather sound off.')
  expect(READ_FAILED).toBe('The weather could not be read just now. Try /weather again in a moment.')
  expect(savedForNextReply('on')).toBe('Weather sound is on. It takes effect with the next reading.')
})
