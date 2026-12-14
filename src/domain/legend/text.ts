/** Lower-case, diacritics-insensitive text for search ("cunj" finds "Čunj", "dj" not needed for "đ"). */
export function normalizeSearch(text: string): string {
  return text
    .toLocaleLowerCase('sr-Latn')
    .replace(/đ/g, 'dj')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
}

export function matchesSearch(query: string, ...fields: (string | null | undefined)[]): boolean {
  const q = normalizeSearch(query.trim())
  if (!q) return true
  return fields.some((field) => field && normalizeSearch(field).includes(q))
}
