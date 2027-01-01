import { beforeEach, describe, expect, it, vi } from 'vitest'

// Mocks declared with vi.hoisted so the factories below can reference them.
const mocks = vi.hoisted(() => ({
  collection: vi.fn(),
  doc: vi.fn(),
  addDoc: vi.fn(),
  updateDoc: vi.fn(),
  deleteDoc: vi.fn(),
  onSnapshot: vi.fn(),
  // Comparable sentinel: updateBook must pass deleteField() output through.
  deleteField: vi.fn(() => ({ __deleted: true })),
  getFirebase: vi.fn(),
}))

vi.mock('firebase/firestore', () => ({
  collection: mocks.collection,
  doc: mocks.doc,
  addDoc: mocks.addDoc,
  updateDoc: mocks.updateDoc,
  deleteDoc: mocks.deleteDoc,
  onSnapshot: mocks.onSnapshot,
  deleteField: mocks.deleteField,
}))

vi.mock('./firebase', () => ({
  getFirebase: mocks.getFirebase,
}))

import type { Book } from '../types/book'
import {
  createBook,
  deleteBook,
  mapBooksError,
  subscribeToBooks,
  updateBook,
} from './booksService'

const fakeDb = { name: 'fake-db' } as never
const fakeBooksRef = { name: 'books-ref' } as never
const fakeBookRef = { name: 'book-ref' } as never
const fakeUnsubscribe = vi.fn()

// Minimal fake QuerySnapshot: only forEach is used by the service.
function makeSnapshot(
  docs: Array<{ id: string; data: Record<string, unknown> }>,
) {
  return {
    forEach: (
      callback: (docSnapshot: {
        id: string
        data: () => Record<string, unknown>
      }) => void,
    ) => {
      for (const entry of docs) {
        callback({ id: entry.id, data: () => entry.data })
      }
    },
  }
}

// Grabs the callbacks passed to onSnapshot (query, onNext, onError).
function getSnapshotCallbacks() {
  const call = mocks.onSnapshot.mock.calls[0] as unknown as [
    unknown,
    (snapshot: ReturnType<typeof makeSnapshot>) => void,
    (error: Error) => void,
  ]
  return { query: call[0], onNext: call[1], onError: call[2] }
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.getFirebase.mockReturnValue({ db: fakeDb })
  mocks.collection.mockReturnValue(fakeBooksRef)
  mocks.doc.mockReturnValue(fakeBookRef)
  mocks.onSnapshot.mockReturnValue(fakeUnsubscribe)
  mocks.addDoc.mockResolvedValue({ id: 'auto-id' })
  mocks.updateDoc.mockResolvedValue(undefined)
  mocks.deleteDoc.mockResolvedValue(undefined)
})

describe('subscribeToBooks', () => {
  it('se suscribe a users/{uid}/books y devuelve el unsubscribe de onSnapshot', () => {
    const onNext = vi.fn()
    const onError = vi.fn()

    const unsubscribe = subscribeToBooks('uid-1', onNext, onError)

    // Aislamiento por usuario: la query siempre cuelga de users/{uid}/books.
    expect(mocks.collection).toHaveBeenCalledExactlyOnceWith(
      fakeDb,
      'users',
      'uid-1',
      'books',
    )
    expect(mocks.onSnapshot).toHaveBeenCalledOnce()
    expect(getSnapshotCallbacks().query).toBe(fakeBooksRef)
    expect(unsubscribe).toBe(fakeUnsubscribe)
  })

  it('entrega a onNext los libros reconstruidos con el id del doc', () => {
    const onNext = vi.fn()
    subscribeToBooks('uid-1', onNext, vi.fn())

    const { onNext: emit } = getSnapshotCallbacks()
    emit(
      makeSnapshot([
        {
          id: 'book-a',
          data: {
            title: 'Dune',
            authors: ['Frank Herbert'],
            status: 'reading',
            tags: ['scifi'],
            coverId: 42,
            createdAt: 100,
            updatedAt: 200,
          },
        },
      ]),
    )

    const expected: Book = {
      id: 'book-a',
      title: 'Dune',
      authors: ['Frank Herbert'],
      status: 'reading',
      tags: ['scifi'],
      coverId: 42,
      createdAt: 100,
      updatedAt: 200,
    }
    expect(onNext).toHaveBeenCalledExactlyOnceWith([expected])
  })

  it('entrega una lista vacía cuando la biblioteca no tiene libros', () => {
    const onNext = vi.fn()
    subscribeToBooks('uid-1', onNext, vi.fn())

    getSnapshotCallbacks().onNext(makeSnapshot([]))

    expect(onNext).toHaveBeenCalledExactlyOnceWith([])
  })

  it('descarta docs inválidos y conserva los válidos', () => {
    const onNext = vi.fn()
    subscribeToBooks('uid-1', onNext, vi.fn())

    const { onNext: emit } = getSnapshotCallbacks()
    emit(
      makeSnapshot([
        // Válido.
        {
          id: 'ok',
          data: {
            title: 'Dune',
            authors: [],
            status: 'to-read',
            tags: [],
            createdAt: 1,
            updatedAt: 2,
          },
        },
        // Sin title → descartado.
        {
          id: 'no-title',
          data: {
            authors: [],
            status: 'to-read',
            tags: [],
            createdAt: 1,
            updatedAt: 2,
          },
        },
        // Status inválido → descartado.
        {
          id: 'bad-status',
          data: {
            title: 'X',
            authors: [],
            status: 'finished',
            tags: [],
            createdAt: 1,
            updatedAt: 2,
          },
        },
        // createdAt no numérico → descartado.
        {
          id: 'bad-timestamp',
          data: {
            title: 'X',
            authors: [],
            status: 'read',
            tags: [],
            createdAt: 'ayer',
            updatedAt: 2,
          },
        },
      ]),
    )

    expect(onNext).toHaveBeenCalledExactlyOnceWith([
      expect.objectContaining({ id: 'ok' }),
    ])
    expect(onNext.mock.calls[0][0]).toHaveLength(1)
  })

  it('normaliza authors/tags ausentes o no-array a [] sin descartar el doc', () => {
    const onNext = vi.fn()
    subscribeToBooks('uid-1', onNext, vi.fn())

    const { onNext: emit } = getSnapshotCallbacks()
    emit(
      makeSnapshot([
        {
          id: 'weird',
          data: {
            title: 'Dune',
            authors: 'no-array',
            status: 'to-read',
            createdAt: 1,
            updatedAt: 2,
          },
        },
      ]),
    )

    expect(onNext).toHaveBeenCalledExactlyOnceWith([
      expect.objectContaining({ id: 'weird', authors: [], tags: [] }),
    ])
  })

  it('normaliza authors/tags con elementos no-cadena a [] (array mixto)', () => {
    const onNext = vi.fn()
    subscribeToBooks('uid-1', onNext, vi.fn())

    const { onNext: emit } = getSnapshotCallbacks()
    emit(
      makeSnapshot([
        {
          id: 'mixed',
          data: {
            title: 'Dune',
            authors: ['Frank Herbert', 42],
            status: 'to-read',
            tags: [null],
            createdAt: 1,
            updatedAt: 2,
          },
        },
      ]),
    )

    expect(onNext).toHaveBeenCalledExactlyOnceWith([
      expect.objectContaining({ id: 'mixed', authors: [], tags: [] }),
    ])
  })

  it('no incluye claves opcionales ausentes ni mal tipadas (nunca undefined)', () => {
    const onNext = vi.fn()
    subscribeToBooks('uid-1', onNext, vi.fn())

    const { onNext: emit } = getSnapshotCallbacks()
    emit(
      makeSnapshot([
        {
          id: 'minimal',
          data: {
            title: 'Dune',
            status: 'to-read',
            createdAt: 1,
            updatedAt: 2,
            isbn: 12345, // no es string → la clave no debe existir
            coverId: 'grande', // no es number → la clave no debe existir
          },
        },
      ]),
    )

    const book = onNext.mock.calls[0][0][0] as Book
    expect('isbn' in book).toBe(false)
    expect('coverId' in book).toBe(false)
    expect('openLibraryKey' in book).toBe(false)
    expect('startDate' in book).toBe(false)
    expect('endDate' in book).toBe(false)
  })

  it('propaga el error al callback onError', () => {
    const onError = vi.fn()
    subscribeToBooks('uid-1', vi.fn(), onError)

    const { onError: emit } = getSnapshotCallbacks()
    const error = new Error('fallo de red')
    emit(error)

    expect(onError).toHaveBeenCalledExactlyOnceWith(error)
  })
})

describe('createBook', () => {
  const input = {
    title: 'Dune',
    authors: ['Frank Herbert'],
    status: 'to-read' as const,
    tags: ['scifi'],
    openLibraryKey: undefined,
    isbn: undefined,
  }

  it('crea el doc con timestamps y sin claves undefined', async () => {
    const result = await createBook('uid-1', input)

    expect(result).toEqual({ ok: true })
    expect(mocks.collection).toHaveBeenCalledExactlyOnceWith(
      fakeDb,
      'users',
      'uid-1',
      'books',
    )
    expect(mocks.addDoc).toHaveBeenCalledOnce()
    const [ref, data] = mocks.addDoc.mock.calls[0] as unknown as [
      unknown,
      Record<string, unknown>,
    ]
    expect(ref).toBe(fakeBooksRef)
    expect(data['title']).toBe('Dune')
    expect(data['authors']).toEqual(['Frank Herbert'])
    expect(typeof data['createdAt']).toBe('number')
    expect(typeof data['updatedAt']).toBe('number')
    expect(data['createdAt']).toBe(data['updatedAt'])
    // Ninguna clave undefined: las omitidas no existen en el objeto.
    expect('openLibraryKey' in data).toBe(false)
    expect('isbn' in data).toBe(false)
    for (const value of Object.values(data)) {
      expect(value).not.toBeUndefined()
    }
  })

  it('mapea el error de Firestore a un mensaje en español sin lanzar', async () => {
    mocks.addDoc.mockRejectedValueOnce({ code: 'permission-denied' })

    const result = await createBook('uid-1', input)

    expect(result).toEqual({
      ok: false,
      message: 'No tienes permiso para modificar tus libros.',
    })
  })

  it('no lanza si getFirebase falla por configuración incompleta', async () => {
    mocks.getFirebase.mockImplementationOnce(() => {
      throw new Error('Faltan variables de entorno de Firebase')
    })

    const result = await createBook('uid-1', input)

    expect(result).toEqual({
      ok: false,
      message: 'No se ha podido guardar el cambio. Inténtalo de nuevo.',
    })
    expect(mocks.addDoc).not.toHaveBeenCalled()
  })
})

describe('updateBook', () => {
  it('aplica el parche, renueva updatedAt y traduce undefined a deleteField()', async () => {
    const result = await updateBook('uid-1', 'book-1', {
      status: 'reading',
      endDate: undefined,
      tags: ['favoritos'],
    })

    expect(result).toEqual({ ok: true })
    expect(mocks.doc).toHaveBeenCalledExactlyOnceWith(
      fakeDb,
      'users',
      'uid-1',
      'books',
      'book-1',
    )
    expect(mocks.updateDoc).toHaveBeenCalledOnce()
    const [ref, updates] = mocks.updateDoc.mock.calls[0] as unknown as [
      unknown,
      Record<string, unknown>,
    ]
    expect(ref).toBe(fakeBookRef)
    expect(updates['status']).toBe('reading')
    expect(updates['tags']).toEqual(['favoritos'])
    // deleteField() con su centinela comparable.
    expect(updates['endDate']).toEqual({ __deleted: true })
    expect(typeof updates['updatedAt']).toBe('number')
    // Ninguna clave con valor undefined en el payload enviado.
    for (const value of Object.values(updates)) {
      expect(value).not.toBeUndefined()
    }
  })

  it('mapea el error de Firestore a un mensaje en español sin lanzar', async () => {
    mocks.updateDoc.mockRejectedValueOnce({ code: 'not-found' })

    const result = await updateBook('uid-1', 'book-1', { status: 'read' })

    expect(result).toEqual({ ok: false, message: 'El libro ya no existe.' })
  })

  it('no lanza si getFirebase falla por configuración incompleta', async () => {
    mocks.getFirebase.mockImplementationOnce(() => {
      throw new Error('Faltan variables de entorno de Firebase')
    })

    const result = await updateBook('uid-1', 'book-1', { status: 'read' })

    expect(result).toEqual({
      ok: false,
      message: 'No se ha podido guardar el cambio. Inténtalo de nuevo.',
    })
    expect(mocks.updateDoc).not.toHaveBeenCalled()
  })
})

describe('deleteBook', () => {
  it('borra el doc de users/{uid}/books/{bookId}', async () => {
    const result = await deleteBook('uid-1', 'book-1')

    expect(result).toEqual({ ok: true })
    expect(mocks.doc).toHaveBeenCalledExactlyOnceWith(
      fakeDb,
      'users',
      'uid-1',
      'books',
      'book-1',
    )
    expect(mocks.deleteDoc).toHaveBeenCalledExactlyOnceWith(fakeBookRef)
  })

  it('mapea el error de Firestore a un mensaje en español sin lanzar', async () => {
    mocks.deleteDoc.mockRejectedValueOnce({ code: 'unavailable' })

    const result = await deleteBook('uid-1', 'book-1')

    expect(result).toEqual({
      ok: false,
      message:
        'Servicio no disponible. Comprueba tu conexión e inténtalo de nuevo.',
    })
  })

  it('no lanza si getFirebase falla por configuración incompleta', async () => {
    mocks.getFirebase.mockImplementationOnce(() => {
      throw new Error('Faltan variables de entorno de Firebase')
    })

    const result = await deleteBook('uid-1', 'book-1')

    expect(result).toEqual({
      ok: false,
      message: 'No se ha podido guardar el cambio. Inténtalo de nuevo.',
    })
    expect(mocks.deleteDoc).not.toHaveBeenCalled()
  })
})

describe('mapBooksError', () => {
  it('mapea permission-denied', () => {
    expect(mapBooksError({ code: 'permission-denied' })).toBe(
      'No tienes permiso para modificar tus libros.',
    )
  })

  it('mapea unavailable', () => {
    expect(mapBooksError({ code: 'unavailable' })).toBe(
      'Servicio no disponible. Comprueba tu conexión e inténtalo de nuevo.',
    )
  })

  it('mapea not-found y failed-precondition', () => {
    expect(mapBooksError({ code: 'not-found' })).toBe('El libro ya no existe.')
    expect(mapBooksError({ code: 'failed-precondition' })).toBe(
      'El libro ya no existe.',
    )
  })

  it('usa el mensaje por defecto sin code o con code desconocido', () => {
    const fallback = 'No se ha podido guardar el cambio. Inténtalo de nuevo.'
    expect(mapBooksError({})).toBe(fallback)
    expect(mapBooksError({ code: 'algo-raro' })).toBe(fallback)
  })

  it('nunca expone el mensaje crudo: null, string o Error sin code', () => {
    const fallback = 'No se ha podido guardar el cambio. Inténtalo de nuevo.'
    expect(mapBooksError(null)).toBe(fallback)
    expect(mapBooksError('boom')).toBe(fallback)
    expect(mapBooksError(new Error('internal failure'))).toBe(fallback)
  })
})