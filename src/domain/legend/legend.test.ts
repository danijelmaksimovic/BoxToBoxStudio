import { describe, expect, it } from 'vitest'
import { defaultLegendPayload, emptyLegendPayload } from './defaultLegend'
import { parseLegendFile, toLegendExport } from './exchange'
import { legendExportSchema, symbolInputSchema, type SymbolFormValues } from './schemas'
import { matchesSearch } from './text'
import type { LegendDetail } from './types'

const validSymbol: SymbolFormValues = {
  categoryId: 'c1',
  name: 'Igrač',
  shape: 'circle',
  fillColor: '#2563EB',
  strokeColor: '#FFFFFF',
  lineStyle: null,
  strokeWidth: 1.5,
  label: '',
  number: null,
  size: 2,
  description: '',
  svgMarkup: null,
  isActive: true,
}

describe('default legend', () => {
  it('is a valid export payload with 9 categories', () => {
    const payload = defaultLegendPayload()
    expect(legendExportSchema.safeParse(payload).success).toBe(true)
    expect(payload.categories).toHaveLength(9)
    expect(payload.symbols.length).toBeGreaterThan(15)
  })

  it('empty legend has categories and no symbols', () => {
    const payload = emptyLegendPayload('Moja')
    expect(payload.legend.name).toBe('Moja')
    expect(payload.symbols).toEqual([])
  })
})

describe('symbolInputSchema', () => {
  it('normalizes empty label to null and drops line style for non-lines', () => {
    const result = symbolInputSchema.parse({ ...validSymbol, lineStyle: 'dashed' })
    expect(result.label).toBeNull()
    expect(result.lineStyle).toBeNull()
  })

  it('defaults line style for arrows and clears SVG for non-custom shapes', () => {
    const result = symbolInputSchema.parse({ ...validSymbol, shape: 'arrow', svgMarkup: '<svg/>' })
    expect(result.lineStyle).toBe('solid')
    expect(result.svgMarkup).toBeNull()
  })

  it('reports field errors as message keys', () => {
    const result = symbolInputSchema.safeParse({ ...validSymbol, name: ' ', fillColor: 'blue', shape: 'text' })
    expect(result.success).toBe(false)
    const messages = Object.fromEntries(result.error!.issues.map((i) => [i.path.join('.'), i.message]))
    expect(messages).toMatchObject({ name: 'validation.required', fillColor: 'validation.color' })
  })

  it('requires SVG for custom shapes and a label for text', () => {
    const svg = symbolInputSchema.safeParse({ ...validSymbol, shape: 'custom_svg' })
    expect(svg.error?.issues[0]?.message).toBe('validation.svgRequired')
    const text = symbolInputSchema.safeParse({ ...validSymbol, shape: 'text' })
    expect(text.error?.issues[0]?.message).toBe('validation.labelRequired')
  })
})

describe('import / export', () => {
  const detail: LegendDetail = {
    id: 'l1',
    name: 'Moja legenda',
    description: 'opis',
    isDefault: true,
    sortOrder: 0,
    createdAt: '',
    updatedAt: '',
    categories: [{ id: 'c1', legendId: 'l1', name: 'Igrači', systemKey: 'players', sortOrder: 0 }],
    symbols: [
      {
        ...symbolInputSchema.parse(validSymbol),
        id: 's1',
        legendId: 'l1',
        sortOrder: 0,
        updatedAt: '',
      },
    ],
  }

  it('round-trips through JSON', () => {
    const exported = toLegendExport(detail, { name: 'Kopija' })
    const parsed = parseLegendFile(JSON.stringify(exported))
    expect(parsed.ok).toBe(true)
    if (parsed.ok) {
      expect(parsed.payload.legend.name).toBe('Kopija')
      expect(parsed.payload.symbols[0]!.categoryKey).toBe('c1')
    }
  })

  it('reports invalid JSON and invalid items', () => {
    expect(parseLegendFile('{oops')).toEqual({ ok: false, issues: [{ path: [], message: 'import.notJson' }] })
    const bad = toLegendExport(detail)
    bad.symbols[0]!.fillColor = 'zeleno'
    bad.symbols[0]!.categoryKey = 'nepostoji'
    const result = parseLegendFile(JSON.stringify(bad))
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.issues).toEqual(
        expect.arrayContaining([
          { path: ['symbols', 0, 'fillColor'], message: 'validation.color' },
          { path: ['symbols', 0, 'categoryKey'], message: 'import.unknownCategory' },
        ]),
      )
    }
  })

  it('rejects other file formats', () => {
    const result = parseLegendFile(JSON.stringify({ format: 'something-else', version: 1 }))
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.issues[0]!.message).toBe('import.wrongFormat')
  })
})

describe('matchesSearch', () => {
  it('ignores case and Serbian diacritics', () => {
    expect(matchesSearch('cunj', 'Čunj')).toBe(true)
    expect(matchesSearch('VODJENJE', 'Vođenje lopte')).toBe(true)
    expect(matchesSearch('golman', 'Igrač', 'Golman mog tima')).toBe(true)
    expect(matchesSearch('lopta', 'Igrač')).toBe(false)
    expect(matchesSearch('  ', 'bilo šta')).toBe(true)
  })
})
