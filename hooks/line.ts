// The theme line: sends that go out one at a time, in order, with a bounded wait.
// Pure (no `$`; the clock is passed in), so it is unit tested; register.tsx keeps the side effects.

/** The longest a queued task waits for an earlier one that has not settled. */
export const WAIT_MS = 5_000

/** `chain`: the last task queued. `pending`: tasks not yet settled. `isStuckLogged`: a wait that outlasted `WAIT_MS` was reported. */
export type Line = { chain: Promise<unknown>; pending: number; isStuckLogged: boolean }

/** An empty line. */
export function newLine(): Line {
  return { chain: Promise.resolve(), pending: 0, isStuckLogged: false }
}

/**
 * Runs `task` after the earlier one settles (a rejection there does not block it). Only a task that
 * finds an earlier one still pending arms the timer: it waits `WAIT_MS` at most, calls `onStuck`
 * once per line, and cancels the timer when the earlier task settles first. When an earlier task that
 * a wait timed out on finally settles after this task has settled too, `onLate` is called once (not
 * when it settled within the wait, not when the clock refused the timer, and not while this task is
 * still running, so a re-send queued from `onLate` cannot time out and call `onLate` again): the
 * caller can send again so the older result is not last.
 */
export function inLine<T>(
  line: Line,
  task: () => Promise<T>,
  after: (ms: number, fn: () => void) => { cancel(): void },
  onStuck: () => void,
  onLate?: () => void,
): Promise<T> {
  const before = line.chain.catch(() => undefined)
  // Set when this task itself settles: a late earlier task re-sends only if it now lands after this one.
  let isDone = false
  const ready =
    line.pending > 0
      ? new Promise<void>(resolve => {
          // A clock that refuses a timer must not drop the task: wait for the earlier one with no bound.
          let timer: { cancel(): void } | undefined
          let isTimedOut = false

          try {
            timer = after(WAIT_MS, () => {
              isTimedOut = true

              if (!line.isStuckLogged) {
                line.isStuckLogged = true
                onStuck()
              }

              resolve()
            })
          } catch {
            timer = undefined
          }

          void before.then(() => {
            timer?.cancel()
            resolve()

            if (isTimedOut && isDone) {
              onLate?.()
            }
          })
        })
      : before
  const turn = ready.then(task)
  const settle = () => {
    isDone = true
    line.pending--
  }

  line.pending++
  turn.then(settle, settle)
  line.chain = turn

  return turn
}
