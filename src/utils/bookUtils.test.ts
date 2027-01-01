import { describe, expect, it } from 'vitest'

import type { Book } from '../types/book'
import {
  applyStatusChange,
  findDuplicateBook,
  normalizeText,
  stripUndefinedFields,
} from './bookUtils'

// Minimal book factory: only the fields under test are meaningful.
function makeBook(overrides: Partial<Book> = {}): Book {
  return {
    id: 'book-1',
    title: 'El nombre del viento',
    authors: ['Patrick Rothfuss'],
    status: 'to-read',
    tags: [],
    createdAt: 1_000,
    updatedAt: 1_000,
    ...overrides,
  }
}

describe('normalizeText', () => {
  it('pone todo en minúsculas y quita tildes', () => {
    expect(normalizeText('Corazón Ácido')).toBe('corazon acido')
  })

  it('colapsa espacios internos y recorta los sobrantes', () => {
    expect(normalizeText('  Un   nombre\tlargo  ')).toBe('un nombre largo')
  })

  it('devuelve cadena vacía para entrada vacía', () => {
    expect(normalizeText('')).toBe('')
    expect(normalizeText('   ')).toBe('')
  })
})

describe('findDuplicateBook', () => {
  it('detecta duplicado por openLibraryKey', () => {
    const existing = makeBook({ openLibraryKey: 'OL123W' })
    const duplicate = findDuplicateBook(
      { openLibraryKey: 'OL123W', title: 'Otro título', authors: [] },
      [existing],
    )
    expect(duplicate).toBe(existing)
  })

  it('detecta duplicado por isbn', () => {
    const existing = makeBook({ isbn: '9788445004661' })
    const duplicate = findDuplicateBook(
      { isbn: '9788445004661', title: 'Otro título', authors: ['Otro'] },
      [existing],
    )
    expect(duplicate).toBe(existing)
  })

  it('detecta duplicado por título + primer autor normalizados (tildes, mayúsculas y espacios distintos)', () => {
    const existing = makeBook()
    const duplicate = findDuplicateBook(
      { title: '  el NOMBRE   del VIENTO ', authors: ['PATRICK   ROTHFUSS'] },
      [existing],
    )
    expect(duplicate).toBe(existing)
  })

  it('un libro sin autor solo matchea por título', () => {
    const existing = makeBook({ authors: [] })
    const duplicate = findDuplicateBook(
      { title: 'El nombre del viento', authors: [] },
      [existing],
    )
    expect(duplicate).toBe(existing)
  })

  it('sin autor en el candidato, no matchea existentes con autor', () => {
    const existing = makeBook()
    const duplicate = findDuplicateBook(
      { title: 'El nombre del viento', authors: [] },
      [existing],
    )
    expect(duplicate).toBeNull()
  })

  it('compara sin distinguir mayúsculas', () => {
    const existing = makeBook()
    const duplicate = findDuplicateBook(
      { title: 'EL NOMBRE DEL VIENTO', authors: ['patrick rothfuss'] },
      [existing],
    )
    expect(duplicate).toBe(existing)
  })

  it('devuelve null cuando no hay duplicado', () => {
    const existing = makeBook()
    const duplicate = findDuplicateBook(
      { title: 'Juego de tronos', authors: ['George R. R. Martin'] },
      [existing],
    )
    expect(duplicate).toBeNull()
  })

  it('un candidato con título vacío nunca hace match por fallback', () => {
    const existing = makeBook({ title: '', authors: [] })
    const duplicate = findDuplicateBook(
      { title: '   ', authors: [] },
      [existing],
    )
    expect(duplicate).toBeNull()
  })

  it('prioriza openLibraryKey sobre isbn y sobre el fallback', () => {
    const byKey = makeBook({ id: 'by-key', openLibraryKey: 'OL1' })
    const byIsbn = makeBook({ id: 'by-isbn', isbn: '111' })
    const duplicate = findDuplicateBook(
      { openLibraryKey: 'OL1', isbn: '111', title: 'x', authors: [] },
      [byIsbn, byKey],
    )
    expect(duplicate).toBe(byKey)
  })

  it('si el isbn del candidato no coincide, cae al fallback de título+autor', () => {
    const existing = makeBook({ isbn: '999' })
    const duplicate = findDuplicateBook(
      { isbn: '111', title: 'El nombre del viento', authors: ['Patrick Rothfuss'] },
      [existing],
    )
    expect(duplicate).toBe(existing)
  })
})

describe('stripUndefinedFields', () => {
  it('elimina las claves con valor undefined', () => {
    const source = { a: 1, b: undefined, c: 'texto' }
    expect(stripUndefinedFields(source)).toEqual({ a: 1, c: 'texto' })
    expect('b' in stripUndefinedFields(source)).toBe(false)
  })

  it('conserva valores definidos falsy (0, cadena vacía, false)', () => {
    const source = { zero: 0, empty: '', no: false, ok: true }
    expect(stripUndefinedFields(source)).toEqual(source)
  })

  it('no muta el objeto original', () => {
    const source = { a: 1, b: undefined }
    const result = stripUndefinedFields(source)
    expect(source).toEqual({ a: 1, b: undefined })
    expect('b' in source).toBe(true)
    expect(result).not.toBe(source)
  })

  it('no añade claves nuevas', () => {
    const source = { a: 1 }
    expect(Object.keys(stripUndefinedFields(source))).toEqual(['a'])
  })
})

describe('applyStatusChange', () => {
  it('read → reading con endDate borra endDate y conserva startDate', () => {
    const book = makeBook({
      status: 'read',
      startDate: '2027-01-01',
      endDate: '2027-01-10',
    })
    const result = applyStatusChange(book, 'reading')

    expect(result.endDateRemoved).toBe(true)
    expect(result.book.status).toBe('reading')
    expect(result.book.startDate).toBe('2027-01-01')
    expect('endDate' in result.book).toBe(false)
  })

  it('read → reading sin endDate no informa borrado', () => {
    const book = makeBook({ status: 'read', startDate: '2027-01-01' })
    const result = applyStatusChange(book, 'reading')

    expect(result.endDateRemoved).toBe(false)
    expect(result.book.status).toBe('reading')
    expect(result.book.startDate).toBe('2027-01-01')
  })

  it('otras transiciones solo cambian el status y no tocan las fechas', () => {
    const book = makeBook({
      status: 'to-read',
      startDate: '2027-01-01',
      endDate: '2027-01-10',
    })
    const result = applyStatusChange(book, 'reading')

    expect(result.endDateRemoved).toBe(false)
    expect(result.book).toEqual({ ...book, status: 'reading' })
  })

  it('read → to-read no toca las fechas', () => {
    const book = makeBook({
      status: 'read',
      startDate: '2027-01-01',
      endDate: '2027-01-10',
    })
    const result = applyStatusChange(book, 'to-read')

    expect(result.endDateRemoved).toBe(false)
    expect(result.book).toEqual({ ...book, status: 'to-read' })
  })

  it('no muta el book original', () => {
    const book = makeBook({
      status: 'read',
      startDate: '2027-01-01',
      endDate: '2027-01-10',
    })
    applyStatusChange(book, 'reading')

    expect(book.status).toBe('read')
    expect(book.endDate).toBe('2027-01-10')
  })
})