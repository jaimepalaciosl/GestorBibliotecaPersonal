import { describe, expect, it } from 'vitest'

import {
  hasValidDateRange,
  parseIsoDateToUtc,
  readingDays,
} from './dateUtils'

describe('parseIsoDateToUtc', () => {
  it('convierte una fecha válida a su timestamp UTC', () => {
    expect(parseIsoDateToUtc('1970-01-01')).toBe(0)
    expect(parseIsoDateToUtc('2027-01-01')).toBe(Date.UTC(2027, 0, 1))
  })

  it('devuelve null ante formatos inválidos', () => {
    expect(parseIsoDateToUtc('2027-1-1')).toBeNull()
    expect(parseIsoDateToUtc('hola')).toBeNull()
    expect(parseIsoDateToUtc('2027-13-01')).toBeNull()
    expect(parseIsoDateToUtc('2027-01-32')).toBeNull()
    expect(parseIsoDateToUtc('')).toBeNull()
    expect(parseIsoDateToUtc('2027/01/01')).toBeNull()
  })
})

describe('readingDays', () => {
  it('cuenta 1 día cuando inicio y fin son el mismo día', () => {
    expect(readingDays('2027-05-10', '2027-05-10')).toBe(1)
  })

  it('cuenta el rango normal de forma inclusiva', () => {
    expect(readingDays('2027-01-01', '2027-01-10')).toBe(10)
  })

  it('cruza el cambio de mes y de año correctamente', () => {
    expect(readingDays('2026-12-25', '2027-01-02')).toBe(9)
  })

  it('cuenta el día 29 en un año bisiesto', () => {
    // 2028 es bisiesto: del 28-feb al 1-mar hay 3 días (28, 29 y 1 de marzo).
    expect(readingDays('2028-02-28', '2028-03-01')).toBe(3)
    // 2027 no lo es: del 28-feb al 1-mar hay 2 días.
    expect(readingDays('2027-02-28', '2027-03-01')).toBe(2)
  })

  it('funciona con fechas muy lejanas', () => {
    expect(readingDays('1900-01-01', '2000-01-01')).toBe(36_525)
    expect(readingDays('2027-01-01', '1999-12-31')).toBeNull()
  })

  it('devuelve null si falta alguna de las fechas', () => {
    expect(readingDays(undefined, '2027-01-10')).toBeNull()
    expect(readingDays('2027-01-01', undefined)).toBeNull()
    expect(readingDays(undefined, undefined)).toBeNull()
  })

  it('devuelve null si el rango es inválido (endDate < startDate)', () => {
    expect(readingDays('2027-01-10', '2027-01-01')).toBeNull()
  })

  it('devuelve null ante formatos de fecha inválidos', () => {
    expect(readingDays('2027-1-1', '2027-01-10')).toBeNull()
    expect(readingDays('hola', '2027-01-10')).toBeNull()
    expect(readingDays('2027-01-01', '2027-13-01')).toBeNull()
    expect(readingDays('', '2027-01-10')).toBeNull()
  })
})

describe('hasValidDateRange', () => {
  it('acepta rangos completos y válidos', () => {
    expect(hasValidDateRange('2027-01-01', '2027-01-10')).toBe(true)
    expect(hasValidDateRange('2027-01-01', '2027-01-01')).toBe(true)
  })

  it('rechaza endDate anterior a startDate', () => {
    expect(hasValidDateRange('2027-01-10', '2027-01-01')).toBe(false)
  })

  it('acepta rangos incompletos (un read puede no tener fechas)', () => {
    expect(hasValidDateRange(undefined, '2027-01-10')).toBe(true)
    expect(hasValidDateRange('2027-01-01', undefined)).toBe(true)
    expect(hasValidDateRange(undefined, undefined)).toBe(true)
  })

  it('rechaza rangos con formato inválido cuando ambas fechas están presentes', () => {
    expect(hasValidDateRange('2027-1-1', '2027-01-10')).toBe(false)
    expect(hasValidDateRange('hola', '2027-01-10')).toBe(false)
    expect(hasValidDateRange('2027-01-01', '2027-13-01')).toBe(false)
    expect(hasValidDateRange('', '2027-01-10')).toBe(false)
  })
})