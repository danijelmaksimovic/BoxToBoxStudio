import { normalizeSearch } from '@/domain/legend/text'

/** "Moja legenda – 2026" → "moja-legenda-2026" */
export function slugify(text: string): string {
  return normalizeSearch(text).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'box-to-box'
}

/** Saves data as a JSON file (download on desktop/Android, Files/share on iOS). */
export function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
