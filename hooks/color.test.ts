import { expect, test } from 'claude-code/testing'

import { hexToRgb, mix, rgbToHex } from './color.js'

test('hexToRgb accepts upper and lower case six-digit hex', () => {
  expect(hexToRgb('#ff8000')).toEqual([255, 128, 0])
  expect(hexToRgb('#FF8000')).toEqual([255, 128, 0])
})

test('hexToRgb throws, naming the value, for anything but # plus six hex digits', () => {
  for (const bad of ['#fff', 'fff000', '#ggg000', '', '#ff80001', ' #ff8000']) {
    expect(() => hexToRgb(bad)).toThrow(JSON.stringify(bad))
  }
})

test('rgbToHex throws on a non-finite channel and still clamps and rounds finite ones', () => {
  expect(() => rgbToHex([NaN, 0, 0])).toThrow()
  expect(() => rgbToHex([0, Infinity, 0])).toThrow()
  expect(() => rgbToHex([0, 0, -Infinity])).toThrow()
  expect(rgbToHex([300, -5, 127.5])).toBe('#ff0080')
})

test('mix throws on a non-finite t and keeps its values for valid input', () => {
  expect(() => mix('#000000', '#ffffff', NaN)).toThrow()
  expect(() => mix('#000000', '#ffffff', Infinity)).toThrow()
  expect(mix('#000000', '#ffffff', 0)).toBe('#000000')
  expect(mix('#000000', '#ffffff', 1)).toBe('#ffffff')
  expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080')
  expect(mix('#102030', '#304050', 0.25)).toBe('#182838')
})
