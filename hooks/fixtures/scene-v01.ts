// TEST FIXTURE: verbatim copy of v0.1 hooks/scene.ts (git HEAD before v0.2), import path fixed. AC16 baseline.
// The sky: a pure-vector SVG whose weather follows the context level. Ported
// from the approved mockup's `scene(level, night, opts)` generator.
//
// One document holds both modes (day group, night group; a media query shows
// the one the app is in) and, while the level is settling, the previous level's
// look on top, fading out. At rest (reduced motion strips every animation) only
// the new level shows: the old layer and every clearing effect rest at opacity 0.

import { mix, ramp, sm, type Stop } from '../color.js'

type Ramps = { top: Stop[]; hz: Stop[]; hi: Stop[]; lo: Stop[]; deep: Stop[] }

const DAY_SKY: Ramps = {
  top: [[0, '#3f8fdc'], [30, '#6aa3d8'], [55, '#8798a8'], [75, '#5c6a7a'], [92, '#2d3744'], [100, '#262e39']],
  hz: [[0, '#bfe4f6'], [30, '#d0e2ea'], [55, '#b2bbc2'], [75, '#8c979f'], [92, '#565f6a'], [100, '#4c545e']],
  hi: [[0, '#ffffff'], [30, '#f6f8fa'], [55, '#d4d9de'], [75, '#a6aeb8'], [92, '#6a7480'], [100, '#626b77']],
  lo: [[0, '#dce9f4'], [30, '#c3cfda'], [55, '#9aa5b0'], [75, '#707b88'], [92, '#38414c'], [100, '#323a44']],
  deep: [[0, '#5e8f5d'], [30, '#5f8a62'], [55, '#4d6a5b'], [75, '#3a4f4f'], [92, '#25343a'], [100, '#222f35']],
}

const NIGHT_SKY: Ramps = {
  top: [[0, '#0a1433'], [30, '#101b3c'], [55, '#161f33'], [75, '#12181f'], [92, '#090c12'], [100, '#080b10']],
  hz: [[0, '#2c4478'], [30, '#2b3d62'], [55, '#2a3545'], [75, '#232b36'], [92, '#161b23'], [100, '#141820']],
  hi: [[0, '#56679a'], [30, '#47557c'], [55, '#3a4559'], [75, '#2d3644'], [92, '#232b36'], [100, '#20272f']],
  lo: [[0, '#2d3a62'], [30, '#252f50'], [55, '#212a3b'], [75, '#19202b'], [92, '#10151d'], [100, '#0e131a']],
  deep: [[0, '#12233a'], [55, '#0d1826'], [92, '#070b10'], [100, '#060a0e']],
}

// x, y, scale, level where it starts to appear, weight
const CLOUDS: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [130, 95, 0.75, -40, 0.5], [600, 70, 0.9, -40, 0.5], [380, 120, 1, 5, 1], [650, 150, 1.2, 20, 1],
  [200, 170, 1.3, 30, 1], [480, 60, 1.4, 40, 1], [90, 60, 1.6, 55, 1], [330, 40, 1.9, 62, 1],
  [700, 40, 1.8, 66, 1], [520, 100, 2, 72, 1], [160, 130, 2.1, 76, 1],
]

// dx, dy, rx, ry, which gradient
const PUFF: ReadonlyArray<readonly [number, number, number, number, 'l' | 'h' | 'm']> = [
  [-62, 8, 70, 24, 'l'], [0, 12, 92, 24, 'l'], [62, 8, 68, 22, 'l'], [-42, -12, 52, 30, 'h'],
  [8, -26, 62, 38, 'h'], [56, -10, 48, 28, 'h'], [-6, -6, 82, 28, 'm'],
]

// Stars and trees come from a fixed seed, so the markup is the same every time.
let seed = 11
const rnd = (): number => {
  seed = (seed * 16807) % 2147483647

  return seed / 2147483647
}

const STAR: string[][] = [[], [], []]

for (let i = 0; i < 40; i++) {
  const x = Math.round(rnd() * 800)
  const y = Math.round(rnd() * 250)
  const r = (0.6 + rnd() * 1).toFixed(1)

  STAR[i % 3]?.push(`<circle cx="${x}" cy="${y}" r="${r}"/>`)
}

let TREES = ''

for (let x = -10; x < 820; x += 26) {
  const w = 18 + Math.round(rnd() * 12)
  const h = 22 + Math.round(rnd() * 34)

  TREES += `M${x} 472l${w / 2} -${h}l${w / 2} ${h}z`
}

const RAINBOW = ['#e5534b', '#f08a3c', '#f2cf4a', '#6cbf5a', '#4aa3d8', '#5f6ad0', '#9a5fc4']

// Every moving part rests at a finished look in its plain attributes. The
// clearing parts and the fading old layer rest at opacity 0 and animate from
// visible, so reduced motion shows the new level alone.
const CSS =
  '.ni{display:none}@media (prefers-color-scheme:dark){.dy{display:none}.ni{display:inline}}' +
  '.dr{animation:dr 60s ease-in-out infinite alternate}' +
  '.rn{animation:rn 1.2s linear infinite}' +
  '.gl{animation:gl 11s ease-in-out infinite}' +
  '.bo{animation:bo 20s ease-in-out infinite}' +
  '.tw{animation:tw 8s ease-in-out infinite}' +
  '.sh{animation:sh 9s ease-in-out infinite alternate}' +
  '.o1{animation:o1 8s ease-in-out 1.5s backwards}' +
  '.o4{animation:o4 8s ease-in-out 1s backwards}' +
  '.o2{animation:o2 9s ease-in forwards}' +
  '.o3{animation:o3 5s ease-out}' +
  '.rb{animation:rb 8s ease-in-out 2s}' +
  '.fo{animation:fo 4s ease-in-out}' +
  '.fc{animation:fo 6s ease-in-out}' +
  '@keyframes dr{from{transform:translateX(-26px)}to{transform:translateX(26px)}}' +
  '@keyframes rn{from{transform:translateY(-64px)}to{transform:translateY(0)}}' +
  '@keyframes gl{0%{opacity:0}6%{opacity:1}14%{opacity:.2}20%{opacity:.7}32%,100%{opacity:0}}' +
  '@keyframes bo{0%,100%{opacity:0}3%{opacity:1}9%{opacity:0}}' +
  '@keyframes tw{0%,100%{opacity:.35}50%{opacity:1}}' +
  '@keyframes sh{from{opacity:.7}to{opacity:1}}' +
  '@keyframes o1{0%{opacity:0}30%{opacity:.55}100%{opacity:0}}' +
  '@keyframes o4{0%{opacity:0}25%,65%{opacity:1}100%{opacity:0}}' +
  '@keyframes o2{from{opacity:.9;transform:translateX(0)}to{opacity:0;transform:translateX(260px)}}' +
  '@keyframes o3{from{opacity:.3}}' +
  '@keyframes rb{0%{opacity:0}35%{opacity:1}100%{opacity:0}}' +
  '@keyframes fo{from{opacity:1}}' +
  '@media (prefers-reduced-motion:reduce){.m{animation:none!important}}'

const f = (n: number): string => n.toFixed(2)

/** One full look (defs and picture) for a level, in one mode, ids prefixed `p`. */
function look(L: number, night: boolean, p: string, C: boolean, lite = false): string {
  const K = night ? NIGHT_SKY : DAY_SKY
  const top = ramp(K.top, L)
  const hz = ramp(K.hz, L)
  const hi = ramp(K.hi, L)
  const lo = ramp(K.lo, L)
  const deep = ramp(K.deep, L)
  const g = sm(20, 90, L)
  const rain = sm(50, 76, L) * (0.5 + 0.5 * sm(70, 92, L))
  const sunO = 1 - sm(35, 82, L)
  const glowI = sm(80, 92, L)
  const boltI = sm(86, 94, L)
  const sx = 95
  const mx = 715
  const cy = 95
  // The fading old layer is a picture of where the sky was: no glow, bolt or twinkle.
  const sky = night ? '#b8c8ff' : '#fff6d0'
  const rainC = night ? '#a9bddb' : '#e6eef5'
  let s = '<defs>'

  s += `<linearGradient id="${p}k" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset=".72" stop-color="${hz}"/><stop offset="1" stop-color="${mix(hz, night ? '#2a3a60' : '#ffeccc', 0.5)}"/></linearGradient>`

  for (const [n, c] of [['h', hi], ['l', lo]] as const) {
    s += `<radialGradient id="${p}${n}"><stop offset="0" stop-color="${c}" stop-opacity=".95"/><stop offset=".55" stop-color="${c}" stop-opacity=".7"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`
  }

  const rg = (id: string, c: string, a: number): string =>
    `<radialGradient id="${p}${id}"><stop offset="0" stop-color="${c}" stop-opacity="${a}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`

  s += rg('sg', night ? '#9fb4ff' : '#fff0bd', 0.95)
  s += rg('wg', night ? '#3d5da0' : '#ffd49a', 0.9)
  s += rg('lg', night ? '#c6d4ff' : '#fff4d0', 0.95)
  s += `<radialGradient id="${p}vg"><stop offset="0" stop-color="#000000" stop-opacity="0"/><stop offset="1" stop-color="#05080c" stop-opacity=".7"/></radialGradient>`

  const hzc = night ? mix(hz, '#6a86c0', 0.25) : mix(hz, '#ffffff', 0.35)

  s += `<linearGradient id="${p}z" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hzc}" stop-opacity="0"/><stop offset=".5" stop-color="${hzc}" stop-opacity="1"/><stop offset="1" stop-color="${hzc}" stop-opacity="0"/></linearGradient>`

  const slab = mix(lo, '#000000', night ? 0.25 : 0.2)

  s += `<linearGradient id="${p}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${slab}" stop-opacity="1"/><stop offset="1" stop-color="${slab}" stop-opacity="0"/></linearGradient>`
  s += `<linearGradient id="${p}x" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${sky}" stop-opacity=".5"/><stop offset="1" stop-color="${sky}" stop-opacity="0"/></linearGradient>`
  s += `<pattern id="${p}r1" width="36" height="64" patternUnits="userSpaceOnUse"><path d="M10 6l-4 16M28 30l-4 16M18 50l-3 11" stroke="${rainC}" stroke-width="1.2" stroke-linecap="round" fill="none"/></pattern>`
  s += `<pattern id="${p}r2" width="52" height="64" patternUnits="userSpaceOnUse"><path d="M14 4l-6 24M40 34l-6 24" stroke="${rainC}" stroke-width="1.8" stroke-linecap="round" fill="none"/></pattern>`
  s += `<g id="${p}c">`

  for (const [dx, dy, rx, ry, k] of PUFF) {
    s += `<ellipse cx="${dx}" cy="${dy}" rx="${rx}" ry="${ry}" fill="url(#${p}${k === 'l' ? 'l' : 'h'})"${k === 'm' ? ' opacity=".8"' : ''}/>`
  }

  s += '</g></defs>'
  s += `<rect width="800" height="500" fill="url(#${p}k)"/>`

  const wg = (night ? 0.4 : 0.55) * (1 - sm(0, 45, L))

  if (wg > 0.02) {
    s += `<ellipse cx="400" cy="330" rx="540" ry="130" fill="url(#${p}wg)" opacity="${f(wg)}"/>`
  }

  if (night) {
    const so = (1 - sm(15, 60, L)) * 0.85

    if (so > 0.02) {
      s += `<g fill="#e8eeff" opacity="${f(so)}">${(STAR[0] ?? []).join('')}`

      for (let i = 1; i < 3; i++) {
        s += `<g class="tw m" style="animation-delay:${i * -2.7}s;animation-duration:${6 + i * 2}s">${(STAR[i] ?? []).join('')}</g>`
      }

      s += '</g>'
    }
  }

  if (sunO > 0.02) {
    if (night) {
      s += `<g opacity="${f(sunO)}"><circle cx="${mx}" cy="${cy}" r="170" fill="url(#${p}sg)"/><circle cx="${mx}" cy="${cy}" r="25" fill="#f2efdc"/><circle cx="${mx - 8}" cy="${cy - 5}" r="5" fill="#d9d6c2" opacity=".6"/><circle cx="${mx + 7}" cy="${cy + 8}" r="7" fill="#d9d6c2" opacity=".45"/><circle cx="${mx + 9}" cy="${cy - 9}" r="3" fill="#d9d6c2" opacity=".5"/></g>`
    } else {
      s += `<g opacity="${f(sunO)}"><circle cx="${sx}" cy="${cy}" r="210" fill="url(#${p}sg)"/><circle cx="${sx}" cy="${cy}" r="32" fill="#fff6d2"/><circle cx="${sx}" cy="${cy}" r="44" fill="#fff6d2" opacity=".35"/></g>`
    }
  }

  // The clearing's sun (or moon) breaks through and fades again; at rest it is gone,
  // so a still picture shows the new level's own sky.
  if (C) {
    const bx = night ? mx : 110
    const disc = night ? '#f2efdc' : '#fff6d2'

    s += `<g class="o4 m" opacity="0"><circle cx="${bx}" cy="${cy}" r="210" fill="url(#${p}sg)"/><circle cx="${bx}" cy="${cy}" r="${night ? 25 : 32}" fill="${disc}"/></g>`
    s += `<circle class="o1 m" cx="${bx}" cy="${cy}" r="280" fill="url(#${p}sg)" opacity="0" style="animation-delay:.6s"/>`
  }

  const gs = 0.75 + 0.45 * g

  CLOUDS.forEach(([x, y, sc, th, w], i) => {
    const op = sm(th, th + 35, L) * w

    if (op < 0.02) {
      return
    }

    const per = 50 + i * 9
    const delay = -(((i * 37) % 100) / 100) * per * 2

    s += `<g opacity="${f(op)}"><g class="dr m" style="animation-duration:${per}s;animation-delay:${delay.toFixed(1)}s"><use href="#${p}c" transform="translate(${x} ${y}) scale(${f(sc)} ${f(sc * gs)})"/></g></g>`
  })

  const slo = sm(48, 92, L) * 0.9

  if (slo > 0.02) {
    s += `<rect width="800" height="270" fill="url(#${p}b)" opacity="${f(slo)}"/>`
  }

  if (C) {
    s += `<g class="rb m" opacity="0" style="animation-delay:1s"><g class="sh m"><path d="M${night ? mx : sx} ${cy} L330 500 L470 500Z" fill="url(#${p}x)" opacity=".5"/><path d="M${night ? mx : sx} ${cy} L120 500 L250 500Z" fill="url(#${p}x)" opacity=".4"/><path d="M${night ? mx : sx} ${cy} L520 500 L680 500Z" fill="url(#${p}x)" opacity=".35"/></g></g>`

    const rc = mix(night ? '#2a3350' : '#39424d', '#000000', 0.1)

    s += `<g class="o2 m" opacity="0" fill="${rc}"><ellipse cx="470" cy="70" rx="300" ry="70"/><ellipse cx="620" cy="110" rx="240" ry="60"/><ellipse cx="330" cy="40" rx="260" ry="50"/></g>`
  }

  if (!lite && glowI > 0.02) {
    s += `<g opacity="${f(glowI * 0.85)}"><ellipse class="gl m" cx="300" cy="130" rx="190" ry="80" fill="url(#${p}lg)" opacity="0" style="animation-delay:-9s"/><ellipse class="gl m" cx="570" cy="160" rx="160" ry="66" fill="url(#${p}lg)" opacity="0" style="animation-duration:14s;animation-delay:-8s"/></g>`
  }

  if (!lite && boltI > 0.02) {
    s += `<g opacity="${f(boltI)}"><g class="bo m" opacity="0" style="animation-delay:-17s"><path d="M612 110l-26 62 18 2-34 70 16 2-38 80" fill="none" stroke="#bcd0ff" stroke-opacity=".35" stroke-width="9" stroke-linejoin="round"/><path d="M612 110l-26 62 18 2-34 70 16 2-38 80" fill="none" stroke="#fff7d6" stroke-width="2.6" stroke-linejoin="round"/></g></g>`
  }

  const hzo = 0.45 + 0.3 * sm(50, 92, L)

  s += `<rect y="240" width="800" height="140" fill="url(#${p}z)" opacity="${f(hzo)}"/>`

  const far = mix(hz, deep, 0.3)
  const mid = mix(hz, deep, 0.6)
  const near = mix(hz, deep, 0.85)
  const fore = mix(deep, '#000000', 0.5)

  s += `<path d="M0 330C100 290 180 310 280 295S460 270 560 300S720 285 800 300V500H0Z" fill="${far}"/>`

  if (C) {
    s += `<g class="rb m" opacity="0" style="animation-delay:2.5s">`
    RAINBOW.forEach((c, i) => {
      const r = 372 - i * 6.5

      s += `<path d="M${420 - r} 500A${r} ${r} 0 0 1 ${420 + r} 500" fill="none" stroke="${c}" stroke-width="6.5" opacity="${night ? 0.2 : 0.5}"/>`
    })
    s += '</g>'
  }

  s += `<path d="M0 380C120 340 220 370 330 350S520 330 620 360S740 350 800 360V500H0Z" fill="${mid}"/>`
  s += `<rect y="330" width="800" height="90" fill="url(#${p}z)" opacity="${f(0.4 + 0.2 * sm(40, 90, L))}"/>`
  s += `<path d="M0 440C140 410 260 440 400 425S640 410 800 430V500H0Z" fill="${near}"/>`

  if (C) {
    // The storm's rain thins out as the sky clears: the group fades, the rain in it
    // keeps falling (one animation per element, so neither overrides the other).
    s += `<g class="o3 m" opacity="0"><rect class="rn m" width="800" height="570" fill="url(#${p}r1)" style="animation-duration:1.5s"/></g>`
  }

  if (rain > 0.01 && !lite) {
    s += `<rect class="rn m" width="800" height="570" fill="url(#${p}r1)" opacity="${f(rain * 0.32)}" style="animation-duration:1.5s"/>`
  }

  s += `<path d="${TREES}" fill="${fore}"/><rect y="470" width="800" height="30" fill="${fore}"/>`

  if (rain > 0.01 && !lite) {
    s += `<rect class="rn m" width="800" height="570" fill="url(#${p}r2)" opacity="${f(rain * 0.24)}" style="animation-duration:1s"/>`
  }

  const vg = sm(40, 95, L) * 0.55

  if (vg > 0.02) {
    s += `<rect width="800" height="500" fill="url(#${p}vg)" opacity="${f(vg)}"/>`
  }

  return s
}

export type SceneOptions = {
  /** Level to show, 0..100. */
  level: number
  /** Level to settle from; the old look fades out when it differs from `level`. */
  prev: number
  /** Play the clearing moment (sun breaking through, rainbow, shafts of light). */
  isClearing?: boolean
  /** What the picture says, for a reader that cannot see it. */
  alt: string
}

const round = (n: number): number => Math.round(Math.min(100, Math.max(0, n)))

/** The whole backdrop document for a level, both modes. */
export function buildScene(o: SceneOptions): string {
  const level = round(o.level)
  const prev = round(o.prev)
  const C = o.isClearing === true
  const settles = C || prev !== level
  const fade = C ? 'fc' : 'fo'
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${o.alt}"><style>${CSS}</style>`

  for (const night of [false, true]) {
    const m = night ? 'n' : 'd'

    s += `<g class="${night ? 'ni' : 'dy'}">${look(level, night, `${m}n`, C)}`

    if (settles) {
      s += `<g class="${fade} m" opacity="0">${look(prev, night, `${m}o`, false, true)}</g>`
    }

    s += '</g>'
  }

  return s + '</svg>'
}
