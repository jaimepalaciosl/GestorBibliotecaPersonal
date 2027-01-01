import type { Book, ReadingStatus } from '../types/book'

/**
 * Normalizes a text for comparison: lowercase, no accents (NFD + removing
 * diacritics), collapsed and trimmed whitespace. Pure and testable, so the
 * duplicate detection can be verified without any domain object.
 *
 * @param text - Text to normalize.
 * @returns The normalized text.
 */
export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Structural intersection fulfilled by both `Book` and `BookSearchResult`,
 * so the UI can use the duplicate check with Open Library results too.
 */
export interface DuplicateCandidate {
  openLibraryKey?: string
  isbn?: string
  title: string
  authors: string[]
}

/**
 * Returns the first existing book that duplicates the candidate, or null.
 *
 * Matching order follows AGENTS.md:
 * 1. Same `openLibraryKey` (non-empty after trimming).
 * 2. Same `isbn` (non-empty after trimming).
 * 3. Fallback: normalized title + normalized first author (normalized title
 *    only when there is no author). An empty candidate title never matches,
 *    so "empty vs empty" is not a duplicate.
 *
 * @param candidate - Book or search result being checked.
 * @param existing - Books already stored for the user.
 * @returns The duplicated book, or null when there is none.
 */
export function findDuplicateBook(
  candidate: DuplicateCandidate,
  existing: Book[],
): Book | null {
  const candidateKey = candidate.openLibraryKey?.trim()
  if (candidateKey) {
    const byKey = existing.find(
      (book) => book.openLibraryKey?.trim() === candidateKey,
    )
    if (byKey) {
      return byKey
    }
  }

  const candidateIsbn = candidate.isbn?.trim()
  if (candidateIsbn) {
    const byIsbn = existing.find((book) => book.isbn?.trim() === candidateIsbn)
    if (byIsbn) {
      return byIsbn
    }
  }

  // Fallback: title + first author, both normalized. Without author the
  // comparison key is just the normalized title, so a candidate without
  // author only matches existing books without author either.
  const candidateTitle = normalizeText(candidate.title)
  if (!candidateTitle) {
    return null
  }

  const candidateFirstAuthor = normalizeText(candidate.authors[0] ?? '')
  const candidateFallbackKey = `${candidateTitle}|${candidateFirstAuthor}`

  return (
    existing.find(
      (book) =>
        `${normalizeText(book.title)}|${normalizeText(book.authors[0] ?? '')}` ===
        candidateFallbackKey,
    ) ?? null
  )
}

/**
 * Removes keys whose value is `undefined` from a shallow copy of the object.
 * Falsy values (`0`, `''`, `false`) are kept: only `undefined` is dropped.
 * The original object is never mutated, and no extra keys are added.
 *
 * @param obj - Object that may contain undefined-valued keys.
 * @returns A new object without the undefined keys.
 */
export function stripUndefinedFields<T extends object>(obj: T): T {
  const result: Partial<T> = {}

  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      result[key as keyof T] = value as T[keyof T]
    }
  }

  return result as T
}

/** Result of applying a status transition to a book. */
export interface StatusChangeResult {
  book: Book
  /** true when the read→reading transition removed `endDate` (UI must warn). */
  endDateRemoved: boolean
}

/**
 * Applies the AGENTS.md status rule: a `read` book moving to `reading` with
 * an `endDate` loses that date (and keeps `startDate`); any other transition
 * only changes `status` and leaves the dates untouched. It does NOT stamp
 * `updatedAt` — the service layer does that on write. The original book is
 * never mutated.
 *
 * @param book - Current book.
 * @param newStatus - Status the book moves to.
 * @returns The new book and whether `endDate` had to be removed.
 */
export function applyStatusChange(
  book: Book,
  newStatus: ReadingStatus,
): StatusChangeResult {
  if (
    book.status === 'read' &&
    newStatus === 'reading' &&
    book.endDate !== undefined
  ) {
    const { endDate: _removedEndDate, ...bookWithoutEndDate } = book
    return {
      book: { ...bookWithoutEndDate, status: newStatus },
      endDateRemoved: true,
    }
  }

  return { book: { ...book, status: newStatus }, endDateRemoved: false }
}