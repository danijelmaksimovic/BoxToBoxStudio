import { t, type MessageKey } from '@/i18n'
import type { ImportIssue } from '@/domain/legend/exchange'

/** "symbols.3.fillColor" → "Simbol 4 – Boja: …" */
export function describeIssue(issue: ImportIssue, names: { symbols: string[]; categories: string[] }): string {
  const [section, index, field] = issue.path
  const message = t(issue.message as MessageKey)
  if (section === 'symbols' && typeof index === 'number') {
    const name = names.symbols[index]
    const where = t('import.symbolAt', { index: index + 1 }) + (name ? ` („${name}“)` : '')
    return `${where}${field ? ` – ${String(field)}` : ''}: ${message}`
  }
  if (section === 'categories' && typeof index === 'number') {
    return `${t('import.categoryAt', { index: index + 1 })}${field ? ` – ${String(field)}` : ''}: ${message}`
  }
  if (section === 'legend') return `${t('import.fieldLegend')}${index ? ` – ${String(index)}` : ''}: ${message}`
  return message
}
