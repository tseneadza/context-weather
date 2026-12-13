// Small colour and easing helpers. Pure, no platform calls.

export const clamp = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x))

/** Smoothstep from 0 at `a` to 1 at `b`. */
export const sm = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a))

  return t * t * (3 - 2 * t)
}

export type Rgb = [number, number, number]

export const hexToRgb = (hex: string): Rgb => {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) {
    throw new Error(`hexToRgb: expected "#" plus six hex digits, got ${JSON.stringify(hex)}`)
  }

  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ]
}

export const rgbToHex = (rgb: readonly number[]): string =>
  '#' +
  rgb
    .map(v => {
      if (!Number.isFinite(v)) {
        throw new Error(`rgbToHex: channel must be a finite number, got ${v}`)
      }

      return Math.round(clamp(v, 0, 255))
        .toString(16)
        .padStart(2, '0')
    })
    .join('')

/** Linear mix of two six-digit hex colours, `t` 0 (a) to 1 (b). */
export const mix = (a: string, b: string, t: number): string => {
  const A = hexToRgb(a)
  const B = hexToRgb(b)

  return rgbToHex([
    A[0] + (B[0] - A[0]) * t,
    A[1] + (B[1] - A[1]) * t,
    A[2] + (B[2] - A[2]) * t,
  ])
}

export type Stop = readonly [number, string]

/** Colour at `x` on a list of [position, hex] stops, blended between them. */
export const ramp = (stops: readonly Stop[], x: number): string => {
  const first = stops[0]
  const last = stops[stops.length - 1]

  if (first === undefined || last === undefined) {
    return '#000000'
  }

  if (x <= first[0]) {
    return first[1]
  }

  for (let i = 1; i < stops.length; i++) {
    const lo = stops[i - 1]
    const hi = stops[i]

    if (lo !== undefined && hi !== undefined && x <= hi[0]) {
      return mix(lo[1], hi[1], (x - lo[0]) / (hi[0] - lo[0]))
    }
  }

  return last[1]
}

/** WCAG relative luminance. */
export const luminance = (hex: string): number => {
  const [r, g, b] = hexToRgb(hex).map(v => {
    const c = v / 255

    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  }) as Rgb

  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG contrast ratio of two hex colours. */
export const contrast = (a: string, b: string): number => {
  const x = luminance(a)
  const y = luminance(b)

  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}
