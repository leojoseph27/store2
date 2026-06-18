// Tiny slugify helper shared by the API and seed scripts.

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** Ensure uniqueness within a set of existing slugs by appending -2, -3, … */
export function uniqueSlug(base: string, existing: Set<string>): string {
  let slug = base || 'item'
  let n = 2
  while (existing.has(slug)) {
    slug = `${base}-${n}`
    n++
  }
  existing.add(slug)
  return slug
}
