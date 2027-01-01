import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getCoverUrl,
  mapOpenLibraryError,
} from './openLibraryService'

// `fetch` se sustituye por un mock global en cada test (vi.stubGlobal) y se
// restaura al terminar; así los tests de red no dependen del entorno jsdom.
const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
  fetchMock.mockReset()
})

describe('getCoverUrl', () => {
  it('con un coverId entero positivo construye la URL de portada -M', () => {
    expect(getCoverUrl(123)).toBe(
      'https://covers.openlibrary.org/b/id/123-M.jpg',
    )
    expect(getCoverUrl(1)).toBe('https://covers.openlibrary.org/b/id/1-M.jpg')
  })

  it('devuelve null con undefined, null, 0, negativos o no enteros', () => {
    expect(getCoverUrl(undefined)).toBeNull()
    expect(getCoverUrl(null)).toBeNull()
    expect(getCoverUrl(0)).toBeNull()
    expect(getCoverUrl(-5)).toBeNull()
    expect(getCoverUrl(12.5)).toBeNull()
    expect(getCoverUrl(Number.NaN)).toBeNull()
    expect(getCoverUrl(Number.POSITIVE_INFINITY)).toBeNull()
  })
})

describe('mapOpenLibraryError', () => {
  it('mapea el TypeError de red al mensaje de red en español', () => {
    const message = mapOpenLibraryError(
      new TypeError('Failed to fetch'),
    )
    expect(message).toBe(
      'Error de red. Comprueba tu conexión e inténtalo de nuevo.',
    )
    // El mensaje crudo en inglés nunca se expone al usuario.
    expect(message).not.toContain('Failed to fetch')
  })

  it('mapea el SyntaxError de JSON inválido al mensaje genérico', () => {
    const message = mapOpenLibraryError(
      new SyntaxError('Unexpected token < in JSON at position 0'),
    )
    expect(message).toBe('No se han podido buscar libros. Inténtalo de nuevo.')
    expect(message).not.toContain('Unexpected token')
  })

  it('mapea cualquier otro error al mensaje genérico', () => {
    expect(mapOpenLibraryError(new Error('boom'))).toBe(
      'No se han podido buscar libros. Inténtalo de nuevo.',
    )
    expect(mapOpenLibraryError('texto')).toBe(
      'No se han podido buscar libros. Inténtalo de nuevo.',
    )
    expect(mapOpenLibraryError(null)).toBe(
      'No se han podido buscar libros. Inténtalo de nuevo.',
    )
    expect(mapOpenLibraryError(undefined)).toBe(
      'No se han podido buscar libros. Inténtalo de nuevo.',
    )
    expect(mapOpenLibraryError({})).toBe(
      'No se han podido buscar libros. Inténtalo de nuevo.',
    )
  })

  it('detecta el TypeError por duck typing (objeto con name, sin clase concreta)', () => {
    // No se importa ninguna clase concreta: solo se inspecciona `name`.
    expect(mapOpenLibraryError({ name: 'TypeError' })).toBe(
      'Error de red. Comprueba tu conexión e inténtalo de nuevo.',
    )
  })
})