/**
 * A debounced function: same signature as the wrapped one, plus `cancel()`
 * to drop the pending execution.
 */
export interface DebouncedFunction<A extends unknown[]> {
  (...args: A): void
  cancel(): void
}

/**
 * Creates a trailing-edge debounced function: every call restarts the timer,
 * so only the LAST call runs, `waitMs` after the most recent one. No leading
 * or `flush()` variants on purpose (simplicity: the search flow only needs
 * "run once, after the user stops typing").
 *
 * The timer type is `ReturnType<typeof setTimeout>` so the util works both in
 * the browser (number) and in test environments (timer object).
 *
 * @param fn - Function to debounce.
 * @param waitMs - Delay in milliseconds after the last call.
 * @returns The debounced function with a `cancel()` method.
 */
export function debounce<A extends unknown[]>(
  fn: (...args: A) => void,
  waitMs: number,
): DebouncedFunction<A> {
  let timer: ReturnType<typeof setTimeout> | undefined

  const debounced = (...args: A): void => {
    if (timer !== undefined) {
      clearTimeout(timer)
    }
    timer = setTimeout(() => {
      timer = undefined
      fn(...args)
    }, waitMs)
  }

  debounced.cancel = (): void => {
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
  }

  return debounced
}