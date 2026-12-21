import { normalizeText } from '@/domain/exercise/filters'

/** ArrayBuffer → base64 (in chunks: large fonts would overflow the call stack). */
export function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}

/** "Rondo 4v2 – đak" → "rondo-4v2-dak" (safe on every phone and computer). */
export function fileSlug(text: string): string {
  return (
    normalizeText(text)
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'box-to-box'
  )
}

export type ExportFile = { blob: Blob; filename: string }

export function download({ blob, filename }: ExportFile) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Phones and tablets get the system share sheet (save to Files, send to players); computers download. */
export function canShareFile(file: ExportFile): boolean {
  if (typeof navigator.canShare !== 'function' || !matchMedia('(pointer: coarse)').matches) return false
  try {
    return navigator.canShare({ files: [new File([file.blob], file.filename, { type: file.blob.type })] })
  } catch {
    return false
  }
}

export async function share(file: ExportFile): Promise<void> {
  try {
    await navigator.share({ files: [new File([file.blob], file.filename, { type: file.blob.type })], title: file.filename })
  } catch (e) {
    // closing the share sheet is not an error
    if (!(e instanceof DOMException && e.name === 'AbortError')) throw e
  }
}
