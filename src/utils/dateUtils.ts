// Pure date helpers for 'YYYY-MM-DD' strings. All arithmetic is done in UTC
// (Date.UTC + timestamp subtraction) so the result never depends on the
// browser timezone or DST. `new Date(string)` is intentionally avoided
// because its parsing is ambiguous across engines.

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const MS_PER_DAY = 86_400_000

/**
 * Converts a 'YYYY-MM-DD' string to a UTC timestamp.
 *
 * Strict validation: the string must match `^\d{4}-\d{2}-\d{2}$`, the month
 * must be 1-12 and the day 1-31. Returns null for any invalid format instead
 * of throwing, so callers can treat invalid dates as absent.
 *
 * @param date - Date string in 'YYYY-MM-DD' format.
 * @returns UTC timestamp (milliseconds since epoch) or null if invalid.
 */
export function parseIsoDateToUtc(date: string): number | null {
  if (!ISO_DATE_PATTERN.test(date)) {
    return null
  }

  const [year, month, day] = date.split('-').map(Number)

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null
  }

  return Date.UTC(year, month - 1, day)
}

/**
 * Reading days = endDate − startDate + 1 (same day = 1).
 *
 * Returns null when either date is missing, when the format is invalid, or
 * when endDate < startDate (an invalid range yields no reading days).
 *
 * @param startDate - Start date 'YYYY-MM-DD', or undefined.
 * @param endDate - End date 'YYYY-MM-DD', or undefined.
 * @returns Number of reading days, or null if it cannot be computed.
 */
export function readingDays(
  startDate: string | undefined,
  endDate: string | undefined,
): number | null {
  if (startDate === undefined || endDate === undefined) {
    return null
  }

  const startUtc = parseIsoDateToUtc(startDate)
  const endUtc = parseIsoDateToUtc(endDate)

  if (startUtc === null || endUtc === null || endUtc < startUtc) {
    return null
  }

  return Math.round((endUtc - startUtc) / MS_PER_DAY) + 1
}

/**
 * Whether a date range is valid.
 *
 * True unless BOTH dates are present and endDate < startDate. A 'read' book
 * may legitimately have no dates at all, which is not an invalid range.
 *
 * @param startDate - Start date 'YYYY-MM-DD', or undefined.
 * @param endDate - End date 'YYYY-MM-DD', or undefined.
 * @returns true if the range is valid or incomplete.
 */
export function hasValidDateRange(
  startDate: string | undefined,
  endDate: string | undefined,
): boolean {
  if (startDate === undefined || endDate === undefined) {
    return true
  }

  const startUtc = parseIsoDateToUtc(startDate)
  const endUtc = parseIsoDateToUtc(endDate)

  // An invalid format when both dates are present is not a valid range.
  if (startUtc === null || endUtc === null) {
    return false
  }

  return endUtc >= startUtc
}