// Shared helpers for splitting multi-value cells coming from the legacy
// Excel sheet into arrays of normalized child records.
//
// Supported separators (tried in order):  |  ;  ,  newline  tab
// Empty / whitespace-only fragments are dropped.

export type Separator = '|' | ';' | ',' | 'newline' | 'tab'

export const SEPARATORS: Separator[] = ['|', ';', ',', 'newline', 'tab']

const SEPARATOR_REGEX: Record<Separator, RegExp> = {
  '|': /\|/,
  ';': /;/,
  ',': /,/,
  newline: /\r?\n/,
  tab: /\t/,
}

/**
 * Split a raw cell value into cleaned, trimmed values.
 * The function first tries the pipe separator (most common in the supplier
 * sheet), then semicolon, then comma, then newlines and tabs.  Whitespace
 * only entries are removed and duplicates are kept (order preserved) so the
 * operator can spot them in the preview.
 */
export function splitMultiValue(raw: unknown): string[] {
  if (raw === null || raw === undefined) return []
  let text: string
  if (typeof raw === 'number') {
    text = String(raw)
  } else if (typeof raw === 'boolean') {
    text = raw ? 'Yes' : 'No'
  } else if (raw instanceof Date) {
    text = raw.toISOString()
  } else {
    text = String(raw)
  }
  if (!text.trim()) return []

  // Pick the separator that yields the most parts – this handles sheets
  // where some cells use commas and others use pipes.
  let bestParts: string[] = [text]
  for (const sep of SEPARATORS) {
    if (SEPARATOR_REGEX[sep].test(text)) {
      const parts = text.split(SEPARATOR_REGEX[sep]).map((p) => p.trim()).filter(Boolean)
      if (parts.length > bestParts.length) bestParts = parts
    }
  }
  // If nothing split, just trim the whole thing.
  if (bestParts.length === 1) {
    bestParts = [text.trim()]
  }
  return bestParts.filter(Boolean)
}

/** Parse a numeric value that may arrive as string, number or empty cell. */
export function parseNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null
  const cleaned = String(raw).replace(/[^0-9.\-]/g, '')
  if (!cleaned) return null
  const n = Number(cleaned)
  return Number.isFinite(n) ? n : null
}

/** Parse an integer (used for stock counts and pcs). */
export function parseInteger(raw: unknown): number | null {
  const n = parseNumber(raw)
  return n === null ? null : Math.trunc(n)
}

/** Normalize a string cell to a trimmed value or null. */
export function parseString(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null
  const text = String(raw).trim()
  return text || null
}

/**
 * Build a stable sort order for child records based on the order they
 * appeared after splitting the cell.
 */
export function withSortOrder<T extends Record<string, unknown>>(
  values: string[],
  key: keyof T,
): T[] {
  return values.map((value, index) => ({ [key]: value, sortOrder: index }) as T)
}
