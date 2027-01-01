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