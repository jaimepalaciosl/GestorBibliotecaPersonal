import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BookSearchResult } from '../types/book'
import {
  getCoverUrl,
  mapOpenLibraryError,
  normalizeSearchDoc,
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

// Función pura: se testea sin tocar fetch en ningún momento.
describe('normalizeSearchDoc', () => {
  it('mapea un doc completo a BookSearchResult con todos los campos', () => {
    const result = normalizeSearchDoc({
      key: '/works/OL123W',
      title: 'Dune',
      author_name: ['Frank Herbert'],
      cover_i: 8487283,
      isbn: ['9780441013593'],
      page_count: 412,
      first_publish_year: 1965,
    })

    expect(result).toEqual({
      openLibraryKey: '/works/OL123W',
      title: 'Dune',
      authors: ['Frank Herbert'],
      coverId: 8487283,
      isbn: '9780441013593',
      pageCount: 412,
      firstPublishYear: 1965,
    } satisfies BookSearchResult)
  })

  it('guarda key y title con trim', () => {
    const result = normalizeSearchDoc({ key: '  /works/OL1W  ', title: ' Dune ' })
    expect(result?.openLibraryKey).toBe('/works/OL1W')
    expect(result?.title).toBe('Dune')
  })

  it('sin author_name devuelve authors: []', () => {
    const result = normalizeSearchDoc({ key: '/works/OL1W', title: 'Dune' })
    expect(result?.authors).toEqual([])
  })

  it('author_name como cadena suelta no vacía se tolera como [cadena]', () => {
    const result = normalizeSearchDoc({
      key: '/works/OL1W',
      title: 'Dune',
      author_name: '  Frank Herbert  ',
    })
    expect(result?.authors).toEqual(['Frank Herbert'])
  })

  it('author_name con elementos no cadena o vacíos se filtra', () => {
    const result = normalizeSearchDoc({
      key: '/works/OL1W',
      title: 'Dune',
      author_name: ['Frank Herbert', '', '   ', 42, null, 'Otro'],
    })
    expect(result?.authors).toEqual(['Frank Herbert', 'Otro'])
  })

  it('author_name de tipo incorrecto (número) devuelve []', () => {
    const result = normalizeSearchDoc({
      key: '/works/OL1W',
      title: 'Dune',
      author_name: 42,
    })
    expect(result?.authors).toEqual([])
  })

  it('sin cover_i/isbn/first_publish_year las claves NO existen (nunca undefined)', () => {
    const result = normalizeSearchDoc({ key: '/works/OL1W', title: 'Dune' })
    expect(result).not.toBeNull()
    expect('coverId' in (result as object)).toBe(false)
    expect('isbn' in (result as object)).toBe(false)
    expect('pageCount' in (result as object)).toBe(false)
    expect('firstPublishYear' in (result as object)).toBe(false)
  })

  it('cover_i como cadena de dígitos se convierte a número', () => {
    const result = normalizeSearchDoc({
      key: '/works/OL1W',
      title: 'Dune',
      cover_i: '123',
    })
    expect(result?.coverId).toBe(123)
  })

  it('cover_i no utilizable (cadena no numérica, null, NaN) deja la clave ausente', () => {
    for (const coverI of ['abc', '12a', null, Number.NaN, '']) {
      const result = normalizeSearchDoc({
        key: '/works/OL1W',
        title: 'Dune',
        cover_i: coverI,
      })
      expect('coverId' in (result as object)).toBe(false)
    }
  })

  it('isbn mixto devuelve el primer string no vacío con trim, tal cual', () => {
    const result = normalizeSearchDoc({
      key: '/works/OL1W',
      title: 'Dune',
      isbn: ['', ' 9780441013593 ', 123, null],
    })
    // Sin conversión 10↔13: se conserva tal cual (solo trim).
    expect(result?.isbn).toBe('9780441013593')
  })

  it('isbn como cadena suelta no vacía también se acepta', () => {
    const result = normalizeSearchDoc({
      key: '/works/OL1W',
      title: 'Dune',
      isbn: '9780441013593',
    })
    expect(result?.isbn).toBe('9780441013593')
  })

  it('isbn sin strings válidos deja la clave ausente', () => {
    for (const isbn of [[], [123, null], '', '   ']) {
      const result = normalizeSearchDoc({
        key: '/works/OL1W',
        title: 'Dune',
        isbn,
      })
      expect('isbn' in (result as object)).toBe(false)
    }
  })

  it('page_count presente y numérico se mapea', () => {
    const result = normalizeSearchDoc({
      key: '/works/OL1W',
      title: 'Dune',
      page_count: '412',
    })
    expect(result?.pageCount).toBe(412)
  })

  it('first_publish_year plausible se mapea', () => {
    const result = normalizeSearchDoc({
      key: '/works/OL1W',
      title: 'Dune',
      first_publish_year: 1965,
    })
    expect(result?.firstPublishYear).toBe(1965)
  })

  it('first_publish_year fuera de rango o no entero deja la clave ausente', () => {
    const currentYear = new Date().getFullYear()
    for (const year of [999, currentYear + 2, 1965.5, 'abc', null]) {
      const result = normalizeSearchDoc({
        key: '/works/OL1W',
        title: 'Dune',
        first_publish_year: year,
      })
      expect('firstPublishYear' in (result as object)).toBe(false)
    }
  })

  it('docs sin key o con title vacío/no cadena se descartan (null)', () => {
    expect(normalizeSearchDoc({ title: 'Dune' })).toBeNull()
    expect(normalizeSearchDoc({ key: '   ', title: 'Dune' })).toBeNull()
    expect(normalizeSearchDoc({ key: 123, title: 'Dune' })).toBeNull()
    expect(normalizeSearchDoc({ key: '/works/OL1W' })).toBeNull()
    expect(normalizeSearchDoc({ key: '/works/OL1W', title: '   ' })).toBeNull()
    expect(normalizeSearchDoc({ key: '/works/OL1W', title: 42 })).toBeNull()
  })

  it('doc null, array o primitivo no lanza y devuelve null', () => {
    expect(normalizeSearchDoc(null)).toBeNull()
    expect(normalizeSearchDoc(undefined)).toBeNull()
    expect(normalizeSearchDoc([])).toBeNull()
    expect(normalizeSearchDoc([{ key: '/works/OL1W' }])).toBeNull()
    expect(normalizeSearchDoc(42)).toBeNull()
    expect(normalizeSearchDoc('Dune')).toBeNull()
    expect(normalizeSearchDoc(true)).toBeNull()
  })
})