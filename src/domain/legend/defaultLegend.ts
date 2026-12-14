import type { LegendExport } from './schemas'
import type { SystemCategoryKey } from './types'
import { LEGEND_EXPORT_FORMAT } from './schemas'

/** Initial categories of every new legend (names are stored, so the user can rename them). */
export const INITIAL_CATEGORIES: { systemKey: SystemCategoryKey; name: string }[] = [
  { systemKey: 'players', name: 'Igrači' },
  { systemKey: 'goalkeepers', name: 'Golmani' },
  { systemKey: 'opponents', name: 'Protivnici' },
  { systemKey: 'ball', name: 'Lopta' },
  { systemKey: 'equipment', name: 'Oprema' },
  { systemKey: 'movement', name: 'Kretanje' },
  { systemKey: 'passing', name: 'Dodavanje' },
  { systemKey: 'zones', name: 'Taktičke zone' },
  { systemKey: 'custom', name: 'Ostalo' },
]

const svg = (viewBox: string, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${body}</svg>`

/** Equipment drawn top-down; authored in-house (no third-party artwork). */
export const EQUIPMENT_SVG = {
  goal: svg(
    '0 0 60 24',
    '<rect x="2" y="2" width="56" height="20" fill="none" stroke="#ffffff" stroke-width="3"/>' +
      '<path d="M2 9h56M2 15h56M14 2v20M26 2v20M38 2v20M50 2v20" stroke="#ffffff" stroke-width="1" opacity="0.6"/>',
  ),
  miniGoal: svg(
    '0 0 30 16',
    '<rect x="2" y="2" width="26" height="12" fill="none" stroke="#ffffff" stroke-width="2.5"/>' +
      '<path d="M2 8h26M11 2v12M19 2v12" stroke="#ffffff" stroke-width="1" opacity="0.6"/>',
  ),
  mannequin: svg(
    '0 0 24 24',
    '<ellipse cx="12" cy="12" rx="10" ry="6" fill="#1f2937" stroke="#ffffff" stroke-width="1.5"/>' +
      '<circle cx="12" cy="12" r="4" fill="#9ca3af"/>',
  ),
  ladder: svg(
    '0 0 80 20',
    '<rect x="1" y="1" width="78" height="18" fill="none" stroke="#facc15" stroke-width="2"/>' +
      '<path d="M11 1v18M21 1v18M31 1v18M41 1v18M51 1v18M61 1v18M71 1v18" stroke="#facc15" stroke-width="2"/>',
  ),
  hurdle: svg(
    '0 0 30 8',
    '<rect x="2" y="2.5" width="26" height="3" rx="1.5" fill="#f97316"/>' +
      '<rect x="0" y="0" width="3" height="8" rx="1" fill="#e5e7eb"/><rect x="27" y="0" width="3" height="8" rx="1" fill="#e5e7eb"/>',
  ),
}

type SymbolSeed = Omit<LegendExport['symbols'][number], 'sortOrder' | 'isActive' | 'description' | 'lineStyle' | 'label' | 'number' | 'svgMarkup' | 'strokeWidth'> &
  Partial<LegendExport['symbols'][number]>

const SYMBOLS: SymbolSeed[] = [
  { categoryKey: 'players', name: 'Igrač', shape: 'circle', fillColor: '#2563EB', strokeColor: '#FFFFFF', size: 2, description: 'Igrač mog tima' },
  { categoryKey: 'goalkeepers', name: 'Golman', shape: 'circle', fillColor: '#EAB308', strokeColor: '#1F2937', size: 2, description: 'Golman mog tima' },
  { categoryKey: 'goalkeepers', name: 'Golman protivnika', shape: 'circle', fillColor: '#F97316', strokeColor: '#FFFFFF', size: 2 },
  { categoryKey: 'opponents', name: 'Protivnik', shape: 'circle', fillColor: '#DC2626', strokeColor: '#FFFFFF', size: 2 },
  { categoryKey: 'opponents', name: 'Protivnik (X)', shape: 'x', fillColor: '#DC2626', strokeColor: '#DC2626', strokeWidth: 3, size: 2, description: 'Oznaka protivnika kao u svesci' },
  { categoryKey: 'ball', name: 'Lopta', shape: 'circle', fillColor: '#FFFFFF', strokeColor: '#111827', strokeWidth: 1, size: 1 },
  { categoryKey: 'equipment', name: 'Čunj', shape: 'triangle', fillColor: '#F97316', strokeColor: '#C2410C', strokeWidth: 1, size: 1 },
  { categoryKey: 'equipment', name: 'Marker', shape: 'circle', fillColor: '#FACC15', strokeColor: '#CA8A04', strokeWidth: 1, size: 0.8, description: 'Tanjirić / oznaka na terenu' },
  { categoryKey: 'equipment', name: 'Mini gol', shape: 'custom_svg', fillColor: '#FFFFFF', strokeColor: '#FFFFFF', size: 3, svgMarkup: EQUIPMENT_SVG.miniGoal },
  { categoryKey: 'equipment', name: 'Gol', shape: 'custom_svg', fillColor: '#FFFFFF', strokeColor: '#FFFFFF', size: 7.32, svgMarkup: EQUIPMENT_SVG.goal },
  { categoryKey: 'equipment', name: 'Lutka', shape: 'custom_svg', fillColor: '#1F2937', strokeColor: '#FFFFFF', size: 1.2, svgMarkup: EQUIPMENT_SVG.mannequin, description: 'Lutka za slobodne udarce' },
  { categoryKey: 'equipment', name: 'Merdevine', shape: 'custom_svg', fillColor: '#FACC15', strokeColor: '#FACC15', size: 4, svgMarkup: EQUIPMENT_SVG.ladder, description: 'Koordinacione merdevine' },
  { categoryKey: 'equipment', name: 'Prepone', shape: 'custom_svg', fillColor: '#F97316', strokeColor: '#E5E7EB', size: 1.5, svgMarkup: EQUIPMENT_SVG.hurdle },
  { categoryKey: 'movement', name: 'Kretanje bez lopte', shape: 'arrow', fillColor: '#FFFFFF', strokeColor: '#FFFFFF', lineStyle: 'dashed', strokeWidth: 2, size: 2 },
  { categoryKey: 'movement', name: 'Vođenje lopte', shape: 'arrow', fillColor: '#FFFFFF', strokeColor: '#FFFFFF', lineStyle: 'dotted', strokeWidth: 2, size: 2 },
  { categoryKey: 'passing', name: 'Dodavanje', shape: 'arrow', fillColor: '#FFFFFF', strokeColor: '#FFFFFF', lineStyle: 'solid', strokeWidth: 2, size: 2 },
  { categoryKey: 'passing', name: 'Udarac na gol', shape: 'arrow', fillColor: '#FACC15', strokeColor: '#FACC15', lineStyle: 'solid', strokeWidth: 3, size: 2 },
  { categoryKey: 'zones', name: 'Zona', shape: 'square', fillColor: '#FACC15', strokeColor: '#CA8A04', strokeWidth: 1, size: 4, description: 'Taktička zona / prostor' },
  { categoryKey: 'custom', name: 'Tekst', shape: 'text', fillColor: '#FFFFFF', strokeColor: '#FFFFFF', label: 'A', size: 2 },
]

function categoriesPayload(): LegendExport['categories'] {
  return INITIAL_CATEGORIES.map((category, index) => ({
    key: category.systemKey,
    name: category.name,
    systemKey: category.systemKey,
    sortOrder: index,
  }))
}

/** Payload for a brand-new legend: the 9 initial categories, no symbols. */
export function emptyLegendPayload(name: string, description = ''): LegendExport {
  return { format: LEGEND_EXPORT_FORMAT, version: 1, legend: { name, description }, categories: categoriesPayload(), symbols: [] }
}

/** "Default Football Legend" created on first login. */
export function defaultLegendPayload(): LegendExport {
  const order = new Map<string, number>()
  return {
    ...emptyLegendPayload('Default Football Legend', 'Osnovne oznake za igrače, opremu i kretanje.'),
    symbols: SYMBOLS.map((seed) => {
      const sortOrder = order.get(seed.categoryKey) ?? 0
      order.set(seed.categoryKey, sortOrder + 1)
      return {
        lineStyle: null,
        label: null,
        number: null,
        svgMarkup: null,
        strokeWidth: 1.5,
        description: '',
        isActive: true,
        ...seed,
        sortOrder,
      }
    }),
  }
}
