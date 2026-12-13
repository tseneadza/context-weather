import { expect, test } from 'claude-code/testing'

import { inLine, newLine, WAIT_MS } from './line.js'

type Fake = { ms: number; fn: () => void; isCancelled: boolean }

function rig() {
  const timers: Fake[] = []
  const after = (ms: number, fn: () => void) => {
    const t: Fake = { ms, fn, isCancelled: false }

    timers.push(t)

    return { cancel: () => void (t.isCancelled = true) }
  }

  return { timers, after }
}

const gate = () => {
  let open!: () => void
  const done = new Promise<void>(resolve => (open = resolve))

  return { open, done }
}

test('order is kept when an earlier task resolves later', async () => {
  const { after } = rig()
  const line = newLine()
  const g = gate()
  const seen: string[] = []
  const a = inLine(line, async () => (await g.done, seen.push('a'), 'a'), after, () => {})
  const b = inLine(line, async () => (seen.push('b'), 'b'), after, () => {})

  await Promise.resolve()
  expect(seen).toEqual([])
  g.open()
  expect(await Promise.all([a, b])).toEqual(['a', 'b'])
  expect(seen).toEqual(['a', 'b'])
})

test('a rejected task does not block the next', async () => {
  const { after } = rig()
  const line = newLine()
  const a = inLine(line, () => Promise.reject(new Error('no')), after, () => {})

  await expect(a).rejects.toThrow('no')
  expect(await inLine(line, async () => 'ok', after, () => {})).toBe('ok')
})

test('an idle line arms no timer; a pending one arms one, cancelled when the earlier task settles', async () => {
  const { timers, after } = rig()
  const line = newLine()

  await inLine(line, async () => 1, after, () => {})
  expect(timers.length).toBe(0)

  const g = gate()
  const a = inLine(line, () => g.done, after, () => {})
  const b = inLine(line, async () => 2, after, () => {})

  expect(timers.length).toBe(1)
  expect(timers[0]!.ms).toBe(WAIT_MS)
  g.open()
  await Promise.all([a, b])
  expect(timers[0]!.isCancelled).toBe(true)
})

test('a task that never settles is waited for WAIT_MS, then the next runs; onStuck fires once', async () => {
  const { timers, after } = rig()
  const line = newLine()
  let stuck = 0
  const onStuck = () => void stuck++

  void inLine(line, () => new Promise<never>(() => {}), after, onStuck)

  const b = inLine(line, async () => 'b', after, onStuck)

  expect(timers.length).toBe(1)
  timers[0]!.fn()
  expect(await b).toBe('b')
  expect(stuck).toBe(1)

  // The never-settling task still counts as pending, so the next send waits again.
  const c = inLine(line, async () => 'c', after, onStuck)

  expect(timers.length).toBe(2)
  timers[1]!.fn()
  expect(await c).toBe('c')
  expect(stuck).toBe(1)
})

test('a clock that refuses a timer: the next task still waits for the earlier one, then runs', async () => {
  const line = newLine()
  const g = gate()
  const seen: string[] = []
  let stuck = 0
  const refuses = (): { cancel(): void } => {
    throw new Error('clock denied')
  }

  const a = inLine(line, async () => (await g.done, seen.push('a'), 'a'), refuses, () => void stuck++)
  const b = inLine(line, async () => (seen.push('b'), 'b'), refuses, () => void stuck++)

  await Promise.resolve()
  await Promise.resolve()
  expect(seen).toEqual([])
  g.open()
  expect(await Promise.all([a, b])).toEqual(['a', 'b'])
  expect(seen).toEqual(['a', 'b'])
  expect(stuck).toBe(0)
})

test('onLate fires once after a timed-out earlier task settles, not before', async () => {
  const { timers, after } = rig()
  const line = newLine()
  const g = gate()
  let late = 0

  void inLine(line, () => g.done, after, () => {}, () => void late++)

  const b = inLine(line, async () => 'b', after, () => {}, () => void late++)

  timers[0]!.fn()
  expect(await b).toBe('b')
  expect(late).toBe(0)
  g.open()
  for (let i = 0; i < 20; i++) await Promise.resolve()
  expect(late).toBe(1)
})

test('onLate never fires when the earlier task settles within the wait', async () => {
  const { after } = rig()
  const line = newLine()
  const g = gate()
  let late = 0

  const a = inLine(line, () => g.done, after, () => {}, () => void late++)
  const b = inLine(line, async () => 'b', after, () => {}, () => void late++)

  g.open()
  await Promise.all([a, b])
  for (let i = 0; i < 20; i++) await Promise.resolve()
  expect(late).toBe(0)
})

test('onLate never fires when the clock refuses the timer', async () => {
  const line = newLine()
  const g = gate()
  let late = 0
  const refuses = (): { cancel(): void } => {
    throw new Error('clock denied')
  }

  const a = inLine(line, () => g.done, refuses, () => {}, () => void late++)
  const b = inLine(line, async () => 'b', refuses, () => {}, () => void late++)

  g.open()
  await Promise.all([a, b])
  for (let i = 0; i < 20; i++) await Promise.resolve()
  expect(late).toBe(0)
})

test('a re-send queued from onLate behind a slow task cannot feed itself: it stops at two tasks', async () => {
  const { timers, after } = rig()
  const line = newLine()
  const gates: ReturnType<typeof gate>[] = []
  let opened = 0
  const flush = async () => {
    for (let i = 0; i < 20; i++) await Promise.resolve()
  }
  // Every task outlasts WAIT_MS, and onLate queues another onto the same line, as syncTheme does.
  const queue = (): void =>
    void inLine(
      line,
      () => {
        const g = gate()

        gates.push(g)

        return g.done
      },
      after,
      () => {},
      queue,
    )

  queue()
  queue()
  await flush()

  for (let cycle = 0; cycle < 6; cycle++) {
    for (const t of timers.filter(t => !t.isCancelled)) {
      t.isCancelled = true
      t.fn()
    }

    await flush()

    if (opened < gates.length) gates[opened++]!.open()

    await flush()
  }

  expect(gates.length).toBe(2)
  expect(line.pending).toBe(0)
})
