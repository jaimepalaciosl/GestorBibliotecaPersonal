import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BookSearchResult } from '../types/book'
import {
  createSearchController,
  getCoverUrl,
  mapOpenLibraryError,
  normalizeSearchDoc,
  searchBooks,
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

// Minimal fake Response: the service only uses `ok`, `status` and `json()`.
function makeJsonResponse(
  payload: unknown,
  init?: { ok?: boolean; status?: number },
): Response {
  return {
    ok: init?.ok ?? true,
    status: init?.status ?? 200,
    json: () => Promise.resolve(payload),
  } as unknown as Response
}

// Doc completo de ejemplo (search.json real devuelve más campos; el servicio
// solo consume estos).
const fullDoc = {
  key: '/works/OL123W',
  title: 'Dune',
  author_name: ['Frank Herbert'],
  cover_i: 8487283,
  isbn: ['9780441013593'],
  first_publish_year: 1965,
}

// URL recibida por el mock de fetch, parseada para asertar parámetros.
function lastRequestedUrl(): URL {
  const call = fetchMock.mock.calls.at(-1)
  expect(call).toBeDefined()
  return new URL(String(call?.[0]))
}

// Promesa diferida: permite controlar exactamente cuándo "resuelve la red"
// en los tests de cancelación y de resultados obsoletos.
function makeDeferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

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
describe('searchBooks', () => {
  it('mapea una respuesta completa a resultados normalizados', async () => {
    fetchMock.mockResolvedValue(
      makeJsonResponse({ numFound: 1, docs: [fullDoc] }),
    )

    const outcome = await searchBooks('dune')

    expect(outcome).toEqual({
      ok: true,
      results: [
        {
          openLibraryKey: '/works/OL123W',
          title: 'Dune',
          authors: ['Frank Herbert'],
          coverId: 8487283,
          isbn: '9780441013593',
          firstPublishYear: 1965,
        },
      ],
    })
  })

  it('con numFound 0 y docs vacíos devuelve resultados vacíos sin error', async () => {
    fetchMock.mockResolvedValue(makeJsonResponse({ numFound: 0, docs: [] }))

    expect(await searchBooks('xyz')).toEqual({ ok: true, results: [] })
  })

  it('si docs no es un array (anomalía de la API) devuelve resultados vacíos', async () => {
    for (const payload of [{ numFound: 3 }, { docs: 'no-array' }, null, 42]) {
      fetchMock.mockResolvedValue(makeJsonResponse(payload))
      expect(await searchBooks('dune')).toEqual({ ok: true, results: [] })
    }
  })

  it('descarta en silencio los docs inválidos y conserva los válidos', async () => {
    fetchMock.mockResolvedValue(
      makeJsonResponse({
        numFound: 4,
        docs: [fullDoc, { title: 'sin key' }, null, 42],
      }),
    )

    const outcome = await searchBooks('dune')
    expect(outcome.ok).toBe(true)
    if (outcome.ok) {
      expect(outcome.results).toHaveLength(1)
      expect(outcome.results[0]?.openLibraryKey).toBe('/works/OL123W')
    }
  })

  it('con HTTP != 200 devuelve el error en español con el código', async () => {
    fetchMock.mockResolvedValue(makeJsonResponse({}, { ok: false, status: 500 }))

    expect(await searchBooks('dune')).toEqual({
      ok: false,
      message: 'Open Library no respondió (HTTP 500).',
    })
  })

  it('si fetch rechaza con TypeError (red) devuelve el mensaje de red', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))

    expect(await searchBooks('dune')).toEqual({
      ok: false,
      message: 'Error de red. Comprueba tu conexión e inténtalo de nuevo.',
    })
  })

  it('si el JSON es inválido (SyntaxError) devuelve el mensaje genérico', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.reject(new SyntaxError('Unexpected token <')),
    })

    expect(await searchBooks('dune')).toEqual({
      ok: false,
      message: 'No se han podido buscar libros. Inténtalo de nuevo.',
    })
  })

  it('con señal ya abortada devuelve resultados vacíos sin llamar a fetch', async () => {
    const controller = new AbortController()
    controller.abort()

    const outcome = await searchBooks('dune', { signal: controller.signal })

    expect(outcome).toEqual({ ok: true, results: [] })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('el AbortError (duck typing) no se reporta como error', async () => {
    const abortError = new Error('The user aborted a request.')
    abortError.name = 'AbortError'
    fetchMock.mockRejectedValue(abortError)

    expect(await searchBooks('dune')).toEqual({ ok: true, results: [] })
  })

  it('query vacía o en blanco devuelve resultados vacíos SIN llamar a fetch', async () => {
    expect(await searchBooks('')).toEqual({ ok: true, results: [] })
    expect(await searchBooks('   ')).toEqual({ ok: true, results: [] })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('construye la URL con q codificado y limit 20 por defecto', async () => {
    fetchMock.mockResolvedValue(makeJsonResponse({ numFound: 0, docs: [] }))

    await searchBooks('señor   dune')

    const url = lastRequestedUrl()
    expect(`${url.origin}${url.pathname}`).toBe(
      'https://openlibrary.org/search.json',
    )
    expect(url.searchParams.get('q')).toBe('señor   dune')
    expect(url.searchParams.get('limit')).toBe('20')
  })

  it('el limit personalizado pasa tal cual a la URL', async () => {
    fetchMock.mockResolvedValue(makeJsonResponse({ numFound: 0, docs: [] }))

    await searchBooks('dune', { limit: 5 })

    expect(lastRequestedUrl().searchParams.get('limit')).toBe('5')
  })

  it('propaga la signal al fetch', async () => {
    fetchMock.mockResolvedValue(makeJsonResponse({ numFound: 0, docs: [] }))
    const controller = new AbortController()

    await searchBooks('dune', { signal: controller.signal })

    expect(fetchMock).toHaveBeenCalledWith(expect.any(String), {
      signal: controller.signal,
    })
  })
})

// Vacía la cola de microtasks: la cadena fetch → json → then del servicio
// necesita varios ticks antes de llamar a onResults.
async function flushMicrotasks(): Promise<void> {
  for (let i = 0; i < 10; i += 1) {
    await Promise.resolve()
  }
}

describe('createSearchController', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  it('con debounce, N búsquedas rápidas provocan 1 fetch con la última query', async () => {
    fetchMock.mockResolvedValue(makeJsonResponse({ numFound: 0, docs: [] }))
    const onResults = vi.fn()
    const controller = createSearchController(onResults)

    controller.search('a')
    vi.advanceTimersByTime(100)
    controller.search('ab')
    vi.advanceTimersByTime(100)
    controller.search('abc')
    vi.advanceTimersByTime(300)
    await flushMicrotasks()

    expect(fetchMock).toHaveBeenCalledOnce()
    expect(lastRequestedUrl().searchParams.get('q')).toBe('abc')
    expect(onResults).toHaveBeenCalledOnce()
  })

  it('con el debounce por defecto (300 ms) no ejecuta antes de tiempo', async () => {
    fetchMock.mockResolvedValue(makeJsonResponse({ numFound: 0, docs: [] }))
    const controller = createSearchController(vi.fn())

    controller.search('dune')
    vi.advanceTimersByTime(299)
    expect(fetchMock).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1)
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it('solo entrega el resultado de la última búsqueda y descarta el obsoleto', async () => {
    const onResults = vi.fn()
    const controller = createSearchController(onResults, { debounceMs: 300 })

    // Deferreds para controlar exactamente cuándo resuelve cada fetch.
    const firstFetch = makeDeferred<Response>()
    const secondFetch = makeDeferred<Response>()
    const signals: Array<AbortSignal | undefined> = []
    fetchMock.mockImplementation(
      (_url: unknown, init?: { signal?: AbortSignal }) => {
        signals.push(init?.signal)
        return signals.length === 1 ? firstFetch.promise : secondFetch.promise
      },
    )

    controller.search('A')
    vi.advanceTimersByTime(300)
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(signals[0]?.aborted).toBe(false)

    // Segunda búsqueda con la primera en vuelo: debe abortarla.
    controller.search('B')
    expect(signals[0]?.aborted).toBe(true)
    vi.advanceTimersByTime(300)
    expect(fetchMock).toHaveBeenCalledTimes(2)

    // B resuelve primero, con sus resultados.
    secondFetch.resolve(makeJsonResponse({ numFound: 1, docs: [fullDoc] }))
    await flushMicrotasks()

    expect(onResults).toHaveBeenCalledOnce()
    expect(onResults.mock.calls[0]?.[0]).toEqual({
      ok: true,
      results: [
        {
          openLibraryKey: '/works/OL123W',
          title: 'Dune',
          authors: ['Frank Herbert'],
          coverId: 8487283,
          isbn: '9780441013593',
          firstPublishYear: 1965,
        },
      ],
    })

    // A resuelve tarde: su resultado es obsoleto y NO se entrega.
    firstFetch.resolve(
      makeJsonResponse({
        numFound: 1,
        docs: [{ key: '/works/OL999W', title: 'Obsoleto' }],
      }),
    )
    await flushMicrotasks()

    expect(onResults).toHaveBeenCalledOnce()
  })

  it('cancel() tras search() pendiente impide la ejecución del fetch', async () => {
    fetchMock.mockResolvedValue(makeJsonResponse({ numFound: 0, docs: [] }))
    const onResults = vi.fn()
    const controller = createSearchController(onResults, { debounceMs: 300 })

    controller.search('dune')
    controller.cancel()
    vi.advanceTimersByTime(1000)
    await flushMicrotasks()

    expect(fetchMock).not.toHaveBeenCalled()
    expect(onResults).not.toHaveBeenCalled()
  })

  it('cancel() con petición en vuelo la aborta y no entrega su resultado', async () => {
    const onResults = vi.fn()
    const controller = createSearchController(onResults, { debounceMs: 300 })

    const pendingFetch = makeDeferred<Response>()
    let capturedSignal: AbortSignal | undefined
    fetchMock.mockImplementation(
      (_url: unknown, init?: { signal?: AbortSignal }) => {
        capturedSignal = init?.signal
        return pendingFetch.promise
      },
    )

    controller.search('dune')
    vi.advanceTimersByTime(300)
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(capturedSignal?.aborted).toBe(false)

    controller.cancel()
    expect(capturedSignal?.aborted).toBe(true)

    // Aunque la petición resuelva tarde, su resultado no se entrega.
    pendingFetch.resolve(makeJsonResponse({ numFound: 1, docs: [fullDoc] }))
    await flushMicrotasks()

    expect(onResults).not.toHaveBeenCalled()
  })

  it('query en blanco entrega resultados vacíos de inmediato y cancela lo pendiente', async () => {
    fetchMock.mockResolvedValue(makeJsonResponse({ numFound: 0, docs: [] }))
    const onResults = vi.fn()
    const controller = createSearchController(onResults, { debounceMs: 300 })

    controller.search('dune')
    controller.search('   ')
    // Entrega inmediata, sin esperar el debounce ni llamar a fetch.
    expect(onResults).toHaveBeenCalledOnce()
    expect(onResults).toHaveBeenCalledWith({ ok: true, results: [] })

    vi.advanceTimersByTime(1000)
    await flushMicrotasks()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(onResults).toHaveBeenCalledOnce()
  })
})
