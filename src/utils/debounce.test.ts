import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { debounce } from './debounce'

// Fake timers let us control the clock precisely: no real waiting, and the
// debounce behavior is verified deterministically.
describe('debounce', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('ejecuta una sola vez con los últimos args tras waitMs', () => {
    const fn = vi.fn()
    const debounced = debounce(fn, 300)

    // 5 llamadas rápidas (en menos de 100 ms): solo la última debe ejecutarse.
    for (let i = 1; i <= 5; i += 1) {
      debounced(`query-${i}`)
      vi.advanceTimersByTime(20)
    }

    expect(fn).not.toHaveBeenCalled()

    vi.advanceTimersByTime(300)
    expect(fn).toHaveBeenCalledOnce()
    expect(fn).toHaveBeenCalledWith('query-5')
  })

  it('no ejecuta antes de que transcurra waitMs desde la última llamada', () => {
    const fn = vi.fn()
    const debounced = debounce(fn, 300)

    debounced('a')
    vi.advanceTimersByTime(200)
    debounced('b') // reinicia el timer
    vi.advanceTimersByTime(200)

    expect(fn).not.toHaveBeenCalled()

    vi.advanceTimersByTime(100)
    expect(fn).toHaveBeenCalledOnce()
    expect(fn).toHaveBeenCalledWith('b')
  })

  it('cancel impide la ejecución pendiente', () => {
    const fn = vi.fn()
    const debounced = debounce(fn, 300)

    debounced('a')
    debounced.cancel()
    vi.advanceTimersByTime(1000)

    expect(fn).not.toHaveBeenCalled()
  })

  it('permite volver a programar después de cancel', () => {
    const fn = vi.fn()
    const debounced = debounce(fn, 300)

    debounced('a')
    debounced.cancel()
    debounced('b')
    vi.advanceTimersByTime(300)

    expect(fn).toHaveBeenCalledOnce()
    expect(fn).toHaveBeenCalledWith('b')
  })

  it('cancel sin ejecución pendiente no lanza errores', () => {
    const fn = vi.fn()
    const debounced = debounce(fn, 300)

    expect(() => debounced.cancel()).not.toThrow()
  })
})