import { sr } from './sr'

/**
 * Minimal typed i18n. Serbian (Latin) is the only shipped locale; an `en` dictionary with the
 * same shape can be added later and selected here.
 */
export const LOCALE = 'sr-Latn'

type PluralForms = { one: string; few?: string; many?: string; other: string }

type Paths<T> = {
  [K in keyof T & string]: T[K] extends string
    ? K
    : T[K] extends PluralForms
      ? K
      : `${K}.${Paths<T[K]>}`
}[keyof T & string]

export type MessageKey = Paths<typeof sr>
type Params = Record<string, string | number>

const pluralRules = new Intl.PluralRules(LOCALE)

function lookup(key: string): unknown {
  return key.split('.').reduce<unknown>((node, part) => {
    if (node && typeof node === 'object') return (node as Record<string, unknown>)[part]
    return undefined
  }, sr)
}

function interpolate(template: string, params?: Params): string {
  if (!params) return template
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  )
}

/** Translates a key. Plural entries use `params.count` to pick the form. */
export function t(key: MessageKey, params?: Params): string {
  const value = lookup(key)
  if (typeof value === 'string') return interpolate(value, params)
  if (value && typeof value === 'object' && 'other' in value) {
    const forms = value as PluralForms
    const count = Number(params?.count ?? 0)
    const category = pluralRules.select(count) as keyof PluralForms
    return interpolate(forms[category] ?? forms.other, params)
  }
  return key
}
