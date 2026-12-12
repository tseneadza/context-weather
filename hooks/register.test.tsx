import { expect, mock, test } from 'claude-code/testing'
import type { SessionMeasureInput, ThemeSetArgs } from 'claude-code'

const BACKDROP = {
  plugin: 'context-weather',
  component: 'Backdrop',
  requestId: 'sky',
  props: { scene: 'sky', plugin: 'context-weather', glass: false },
} as const

const HINT = {
  plugin: 'context-weather',
  component: 'PromptHint',
  requestId: 'hint',
  props: { isDraft: false, isWorking: false, hint: 'Enter to send' },
} as const

const run = (args: string) => ({
  command: 'weather',
  args,
  origin: { kind: 'composer' },
  presentation: { isFullscreen: false, columns: 80 },
}) as const

const usage = (percent?: number) => ({
  startedAt: 0,
  context: { window: 200000, ...(percent === undefined ? {} : { percent }) },
  rateLimits: [],
})

test('the first reading sets the theme with a scene and sound, and the hint shows the level', async ($, on) => {
  const sets: ThemeSetArgs[] = []

  mock.store(on)
  on('clock.now', () => ({ value: 1_000_000 }))
  on('command.register', () => ({ value: { command: 'weather' } }))
  on('session.usage', () => ({ value: usage(87) }))
  on('theme.set', (_, e) => {
    sets.push(e)

    return { value: { isDrawn: true, requestId: 'r' } }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  // The engine's own hint line: the terminal draws the tail a hook gives it, while
  // desktop and mobile draw only `hint` (they don't draw `tail` yet).
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    const p = e.props as { hint?: string; tail?: string }

    return <Text>{e.surface === 'terminal' ? `${p.hint ?? ''} ${p.tail ?? ''}` : String(p.hint ?? '')}</Text>
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  expect(sets.length).toBe(1)
  expect(sets[0]?.backdrop).toEqual({ scene: 'sky' })
  expect(sets[0]?.colors).toBeDefined()
  expect(sets[0]?.sound?.ambience).toBeDefined()

  for (const surface of ['terminal', 'desktop', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...HINT, surface })

    const line = (await ui.find({ type: 'Text', text: /87% context/ }))?.text

    expect(line).toBeDefined()
    expect(line).toContain('Enter to send')
    if (surface !== 'terminal') {
      expect(line).toBe('⛈ 87% context · Enter to send')
    }
    await ui.unmount()
  }
})

test('the backdrop draws an Svg on desktop and mobile only', async ($, on) => {
  mock.store(on)
  on('clock.now', () => ({ value: 1_000_000 }))
  on('command.register', () => ({ value: { command: 'weather' } }))
  on('session.usage', () => ({ value: usage(92) }))
  on('theme.set', () => ({ value: { isDrawn: true, requestId: 'r' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)

    return <Text>engine</Text>
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  for (const surface of ['desktop', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...BACKDROP, surface })

    expect(await ui.find({ type: 'Svg' })).toBeDefined()
    await ui.unmount()
  }

  const other = await $.ui.mount({ ...BACKDROP, surface: 'terminal' })

  expect(await other.find({ type: 'Text', text: /engine/ })).toBeDefined()
  await other.unmount()
})

test('/weather shows the level and /weather sound off sets the theme without sound', async ($, on) => {
  const sets: ThemeSetArgs[] = []

  mock.store(on)
  on('clock.now', () => ({ value: 1_000_000 }))
  on('command.register', () => ({ value: { command: 'weather' } }))
  on('session.usage', () => ({ value: usage(71) }))
  on('theme.set', (_, e) => {
    sets.push(e)

    return { value: { isDrawn: true, requestId: 'r' } }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const shown = await $.command.run(run(''))

  expect(shown.text).toBe('Context 71%, rain. Sound is on.')

  const off = await $.command.run(run('sound off'))

  expect(off.text).toBe('Weather sound is off. Cues and ambience are silent.')
  expect(sets[sets.length - 1]?.sound).toBeUndefined()
  expect((await $.command.run(run(''))).text).toBe('Context 71%, rain. Sound is off.')

  await $.command.run(run('sound on'))
  expect(sets[sets.length - 1]?.sound).toBeDefined()
})

const measure = (percent?: number): SessionMeasureInput => ({
  context: { window: 200000, ...(percent === undefined ? {} : { percent }) },
  rateLimits: [],
  changed: ['context'],
})

test('readings re-set the theme only when its look changes, and a compaction plays the clearing', async ($, on) => {
  const sets: ThemeSetArgs[] = []

  mock.store(on)
  on('clock.now', () => ({ value: 1_000_000 }))
  on('command.register', () => ({ value: { command: 'weather' } }))
  on('session.usage', () => ({ value: usage(10) }))
  on('theme.set', (_, e) => {
    sets.push(e)

    return { value: { isDrawn: true, requestId: 'r' } }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('session.compact', () => ({ messages: [{ role: 'user', text: 'summary', toolUses: [] }], tokensAfter: 30000 }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(sets.length).toBe(1)

  // Same colour step and band: the scene redraws, the theme is not sent again.
  await $.session.measure(measure(11))
  expect(sets.length).toBe(1)

  // A new band: sent again.
  await $.session.measure(measure(92))
  expect(sets.length).toBe(2)

  const settling = await $.ui.mount({ ...BACKDROP, surface: 'desktop' })
  const source = JSON.stringify(await settling.drawn())

  expect(source).toContain('class=\\"fo m\\"')
  expect(source).not.toContain('class=\\"rb m\\"')
  await settling.unmount()

  await $.session.compact({ trigger: 'manual', messages: [{ role: 'user', text: 'hi', toolUses: [] }] })

  const clearing = await $.ui.mount({ ...BACKDROP, surface: 'desktop' })

  expect(JSON.stringify(await clearing.drawn())).toContain('class=\\"rb m\\"')
  await clearing.unmount()
  expect((await $.command.run(run(''))).text).toBe('Context 15%, clear. Sound is on.')
})
