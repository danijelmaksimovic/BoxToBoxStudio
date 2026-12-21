const KEY = 'btb.chunkReloadAt'

/**
 * After a new version is deployed, a tab that was already open may ask for page files that no longer exist
 * ("Failed to fetch dynamically imported module"). Then the page is reloaded once to get the new version.
 */
export function isStaleChunkError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '')
  return /dynamically imported module|Importing a module script failed|module script|Unable to preload/i.test(message)
}

/** Reloads unless that already happened in the last 30 s (so a real outage does not loop). */
export function reloadForNewVersion(): boolean {
  try {
    const last = Number(sessionStorage.getItem(KEY) ?? 0)
    if (Date.now() - last < 30_000) return false
    sessionStorage.setItem(KEY, String(Date.now()))
  } catch {
    return false
  }
  window.location.reload()
  return true
}
