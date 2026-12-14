import { useId } from 'react'
import { cn } from '@/lib/cn'

const COLOR_SWATCHES = [
  '#FFFFFF', '#111827', '#2563EB', '#0EA5E9', '#DC2626', '#F97316',
  '#EAB308', '#FACC15', '#16A34A', '#9333EA', '#EC4899', '#6B7280',
]

type ColorFieldProps = { label: string; value: string; onChange: (value: string) => void; error?: string }

/** Colour picker + hex input + quick swatches. */
export function ColorField({ label, value, onChange, error }: ColorFieldProps) {
  const id = useId()
  const valid = /^#[0-9A-Fa-f]{6}$/.test(value)
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-medium">{label}</legend>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={label}
          value={valid ? value : '#000000'}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="h-11 w-14 shrink-0 cursor-pointer rounded-lg border border-border bg-surface p-1"
        />
        <input
          id={id}
          aria-label={`${label} (hex)`}
          value={value}
          maxLength={7}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className={cn('h-11 w-28 rounded-lg border bg-surface px-3 font-mono', error ? 'border-danger' : 'border-border')}
        />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {COLOR_SWATCHES.map((swatch) => (
          <button
            key={swatch}
            type="button"
            title={swatch}
            aria-label={swatch}
            aria-pressed={value.toUpperCase() === swatch}
            onClick={() => onChange(swatch)}
            style={{ backgroundColor: swatch }}
            className={cn(
              'size-7 rounded-full border border-border',
              value.toUpperCase() === swatch && 'ring-2 ring-accent ring-offset-2 ring-offset-surface',
            )}
          />
        ))}
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
    </fieldset>
  )
}
