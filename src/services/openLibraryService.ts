import type { BookSearchResult } from '../types/book'

// Resultado uniforme de la búsqueda (mismo patrón discrimado que AuthResult/
// ServiceResult): el servicio nunca lanza al llamante y la UI solo ramifica.
export type BookSearchOutcome =
  | { ok: true; results: BookSearchResult[] }
  | { ok: false; message: string }

export interface SearchBooksOptions {
  /** Máximo de resultados; por defecto 20. */
  limit?: number
  /** Señal de cancelación (AbortController del consumer). */
  signal?: AbortSignal
}

/**
 * Internal helper: accepts a finite number OR a digits-only string (the API
 * sometimes sends numbers as strings). Single parsing point reused for
 * `coverId`, `pageCount` and `firstPublishYear`, so there is one behavior
 * and one test target for all numeric fields.
 */
function toFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value
  }
  if (typeof value === 'string' && /^\d+$/.test(value)) {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

/**
 * `author_name` normalization: array → keep only non-empty strings (trimmed);
 * a lone non-empty string (wrong type, tolerated) → `[string]`; anything
 * else (missing, number, empty array…) → `[]`.
 */
function normalizeAuthors(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter((item) => item.length > 0)
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    return [value.trim()]
  }
  return []
}

/**
 * `isbn` normalization: first non-empty string of the array (trimmed); a
 * lone non-empty string is also accepted. The value is kept VERBATIM — no
 * 10↔13 conversion: conversion needs a checksum and would desync the
 * exact-string duplicate comparisons done elsewhere (bookUtils).
 */
function normalizeIsbn(value: unknown): string | null {
  const candidates = Array.isArray(value) ? value : [value]
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      return candidate.trim()
    }
  }
  return null
}

/**
 * Defensive normalization of a raw Open Library search doc into a
 * `BookSearchResult` (AGENTS.md rule 4: external data can come incomplete).
 *
 * Rules:
 * - `doc` that is not a plain object (null, array, primitive) → `null`.
 * - Missing, non-string or empty (after trim) `key`/`title` → `null`: a doc
 *   without both is unusable for the UI and for duplicate detection. Both
 *   are stored trimmed.
 * - Optional fields only exist when their value is usable; otherwise the key
 *   is ABSENT from the result (never `undefined`), because Firestore rejects
 *   undefined-valued fields downstream.
 * - `first_publish_year` must be a plausible integer in [1000, current year
 *   + 1]; out-of-range values are dropped.
 *
 * Pure function: no fetch, no side effects, testable in isolation.
 *
 * @param doc - Raw doc from the `docs` array of search.json (unknown shape).
 * @returns The normalized result, or `null` when the doc is unusable.
 */
export function normalizeSearchDoc(doc: unknown): BookSearchResult | null {
  if (typeof doc !== 'object' || doc === null || Array.isArray(doc)) {
    return null
  }

  const raw = doc as Record<string, unknown>

  const key = raw['key']
  if (typeof key !== 'string' || key.trim().length === 0) {
    return null
  }
  const title = raw['title']
  if (typeof title !== 'string' || title.trim().length === 0) {
    return null
  }

  const result: BookSearchResult = {
    openLibraryKey: key.trim(),
    title: title.trim(),
    authors: normalizeAuthors(raw['author_name']),
  }

  // Opcionales numéricos: la clave solo existe si el valor es utilizable.
  const coverId = toFiniteNumber(raw['cover_i'])
  if (coverId !== null) {
    result.coverId = coverId
  }

  const isbn = normalizeIsbn(raw['isbn'])
  if (isbn !== null) {
    result.isbn = isbn
  }

  // search.json no devuelve recuento de páginas hoy; el mapeo queda defensivo
  // para que un cambio futuro de la API no obligue a tocar la UI.
  const pageCount = toFiniteNumber(raw['page_count'])
  if (pageCount !== null) {
    result.pageCount = pageCount
  }

  const year = toFiniteNumber(raw['first_publish_year'])
  if (
    year !== null &&
    Number.isInteger(year) &&
    year >= 1000 &&
    year <= new Date().getFullYear() + 1
  ) {
    result.firstPublishYear = year
  }

  return result
}

/**
 * Construye la URL de portada (tamaño medio) de Open Library para un `coverId`.
 * Devuelve `null` cuando no hay identificador utilizable (ausente, no entero o
 * no positivo): la UI pondrá su propio fallback, el servicio no inventa URLs.
 *
 * @param coverId - Identificador de portada (`cover_i`) o valor vacío.
 * @returns La URL de la portada, o `null` si el identificador no es válido.
 */
export function getCoverUrl(
  coverId: number | null | undefined,
): string | null {
  if (
    typeof coverId !== 'number' ||
    !Number.isInteger(coverId) ||
    coverId <= 0
  ) {
    return null
  }
  return `https://covers.openlibrary.org/b/id/${coverId}-M.jpg`
}

/**
 * Pure function: translates any unknown error into a Spanish message ready
 * to show (same duck-typing pattern as mapBooksError/mapAuthError, without
 * importing concrete classes). A failed `fetch` rejects with `TypeError`
 * (network), while an invalid JSON body rejects with `SyntaxError`; anything
 * else falls back to the generic message. The raw message is never exposed.
 *
 * Note: AbortError never reaches this function — `searchBooks` treats
 * cancellation as an empty (non-error) outcome before mapping errors.
 *
 * @param error - Any value thrown by fetch or response.json().
 * @returns A Spanish message ready to show in the UI.
 */
export function mapOpenLibraryError(error: unknown): string {
  const name =
    typeof error === 'object' && error !== null
      ? (error as { name?: unknown }).name
      : undefined

  if (name === 'TypeError') {
    return 'Error de red. Comprueba tu conexión e inténtalo de nuevo.'
  }
  // SyntaxError (JSON inválido) y cualquier otro error → mensaje genérico.
  return 'No se han podido buscar libros. Inténtalo de nuevo.'
}