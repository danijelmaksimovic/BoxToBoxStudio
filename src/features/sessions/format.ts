import { LOCALE, t } from '@/i18n'
import type { SessionSummary } from '@/domain/session/types'

const dateFormat = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
const dayFormat = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' })

/** "uto, 22. dec 2026." from a YYYY-MM-DD date (read as a local date, not UTC). */
export function formatSessionDate(iso: string | null): string {
  if (!iso) return t('sessions.noDate')
  const [y, m, d] = iso.split('-').map(Number)
  return dateFormat.format(new Date(y!, m! - 1, d!))
}

export const formatDay = (timestamp: string) => dayFormat.format(new Date(timestamp))

/** "3 vežbe · 45 minuta" */
export function sessionMeta(s: Pick<SessionSummary, 'itemCount' | 'totalMinutes'>): string {
  const parts = [t('sessions.itemCount', { count: s.itemCount })]
  if (s.totalMinutes > 0) parts.push(t('count.minutes', { count: s.totalMinutes }))
  return parts.join(' · ')
}
