import type { BookSearchResult } from '../types/book'
import { debounce } from '../utils/debounce'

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

// Default page size for searches; the consumer can override it via options.
const DEFAULT_LIMIT = 20

/**
 * Duck typing on `name`: an aborted fetch rejects with a DOMException (or
 * Error) named 'AbortError', without importing concrete classes.
 */
function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { name?: unknown }).name === 'AbortError'
  )
}

/**
 * Extracts the `docs` array from the JSON payload. Any anomaly (payload not
 * an object, `docs` missing or not an array) yields an empty list: with HTTP
 * 200 the API anomaly is defensive empty results, not a user-facing error
 * (AGENTS.md rule 4).
 */
function extractDocs(payload: unknown): unknown[] {
  if (
    typeof payload === 'object' &&
    payload !== null &&
    !Array.isArray(payload)
  ) {
    const docs = (payload as { docs?: unknown }).docs
    if (Array.isArray(docs)) {
      return docs
    }
  }
  return []
}

/**
 * Searches Open Library (`search.json`) with a single `q` parameter: the API
 * matches title, author, ISBN and free text with one param, so per-field
 * params would be over-engineering. Never throws: returns a discriminated
 * `BookSearchOutcome` (same pattern as the other services).
 *
 * - Empty/blank query → empty results WITHOUT calling fetch.
 * - URL built with `URLSearchParams` (correct accent/space encoding);
 *   `limit` defaults to 20 and is passed through as-is.
 * - AbortError (cancellation triggered by the consumer while typing) is NOT
 *   an error: it becomes empty results. The search controller guarantees
 *   stale outcomes never reach the UI.
 * - HTTP != 200, network failure and invalid JSON become Spanish messages
 *   via the inline status check and `mapOpenLibraryError`.
 *
 * @param query - Raw search text (title, author, ISBN or free text).
 * @param options - `limit` (default 20) and `signal` for cancellation.
 * @returns Success with normalized results, or an error message.
 */
export async function searchBooks(
  query: string,
  options: SearchBooksOptions = {},
): Promise<BookSearchOutcome> {
  if (query.trim().length === 0) {
    return { ok: true, results: [] }
  }

  const { limit = DEFAULT_LIMIT, signal } = options

  // Señal ya abortada antes de llamar: mismo desenlace que una cancelación.
  if (signal?.aborted === true) {
    return { ok: true, results: [] }
  }

  try {
    const url = new URL('https://openlibrary.org/search.json')
    url.searchParams.set('q', query)
    url.searchParams.set('limit', String(limit))

    const response = await fetch(url.toString(), { signal })

    if (!response.ok) {
      // El `status` está a mano aquí, así que el mensaje se construye en línea.
      return {
        ok: false,
        message: `Open Library no respondió (HTTP ${response.status}).`,
      }
    }

    const payload: unknown = await response.json()
    const results = extractDocs(payload)
      .map(normalizeSearchDoc)
      .filter((book): book is BookSearchResult => book !== null)

    return { ok: true, results }
  } catch (error) {
    // La cancelación la dispara el propio consumer al teclear; tratarla como
    // error mostraría mensajes falsos, así que devuelve resultados vacíos.
    if (isAbortError(error)) {
      return { ok: true, results: [] }
    }
    return { ok: false, message: mapOpenLibraryError(error) }
  }
}

export interface SearchController {
  /** Lanza (con debounce) una búsqueda; entrega solo el resultado más reciente. */
  search(query: string): void
  /** Cancela la búsqueda pendiente y la petición en vuelo. */
  cancel(): void
}

/**
 * Envuelve `searchBooks` con debounce + AbortController para que SOLO los
 * resultados de la última búsqueda lleguen a la UI:
 *
 * - `search(query)` reinicia el timer y aborta la petición anterior; al
 *   ejecutarse, el outcome se descarta si su señal quedó abortada (garantía
 *   anti-resultados-obsoletos: una petición vieja que resuelve tarde nunca
 *   se entrega).
 * - Query en blanco: cancela lo pendiente y entrega resultados vacíos de
 *   inmediato (la UI que limpia el input espera limpiar la lista sin esperar
 *   el debounce).
 * - `cancel()` impide la ejecución pendiente y aborta la petición en vuelo;
 *   tras `cancel()` nunca se llama a `onResults`.
 *
 * No expone estado "cargando" (fuera de alcance): la UI puede gestionar su
 * propio indicador entre `search()` y `onResults`.
 *
 * @param onResults - Callback que recibe el outcome de la última búsqueda.
 * @param options - `debounceMs` (por defecto 300).
 * @returns Controlador con `search` y `cancel`.
 */
export function createSearchController(
  onResults: (outcome: BookSearchOutcome) => void,
  options: { debounceMs?: number } = {},
): SearchController {
  const debounceMs = options.debounceMs ?? 300

  // Controlador de la petición en vuelo (null si no hay ninguna).
  let inFlight: AbortController | null = null

  async function runSearch(query: string): Promise<void> {
    const controller = new AbortController()
    inFlight = controller

    const outcome = await searchBooks(query, { signal: controller.signal })

    // Anti-obsoletos: si esta búsqueda fue relevada (señal abortada) mientras
    // estaba en vuelo, su outcome NO debe llegar a la UI.
    if (controller.signal.aborted) {
      return
    }
    onResults(outcome)
  }

  const debouncedRun = debounce((query: string) => {
    void runSearch(query)
  }, debounceMs)

  return {
    search(query: string): void {
      // Una búsqueda nueva releva a cualquier pendiente: timer limpiado y
      // petición en vuelo abortada para que solo sobreviva la más reciente.
      debouncedRun.cancel()
      inFlight?.abort()
      inFlight = null

      if (query.trim().length === 0) {
        onResults({ ok: true, results: [] })
        return
      }

      debouncedRun(query)
    },

    cancel(): void {
      debouncedRun.cancel()
      inFlight?.abort()
      inFlight = null
    },
  }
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