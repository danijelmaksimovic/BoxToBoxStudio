import { useState, type ChangeEvent } from 'react'
import { Copy, Trash2 } from 'lucide-react'
import { t, type MessageKey } from '@/i18n'
import { cn } from '@/lib/cn'
import { sanitizeSvg } from '@/lib/sanitizeSvg'
import { symbolInputSchema, type SymbolFormValues } from '@/domain/legend/schemas'
import { LINE_STYLES, SYMBOL_SHAPES, type LegendDetail, type LegendSymbol, type SymbolAppearance, type SymbolShape } from '@/domain/legend/types'
import { Button } from '@/ui/Button'
import { ColorField } from '@/ui/ColorField'
import { Dialog } from '@/ui/Dialog'
import { Field } from '@/ui/Field'
import { SelectField, TextArea, Toggle } from '@/ui/form'
import { SymbolPreview } from './render/SymbolPreview'
import { useCreateSymbol, useUpdateSymbol } from './queries'

type Errors = Partial<Record<keyof SymbolFormValues, MessageKey>>

const LINE: SymbolShape[] = ['line', 'arrow']
const WITH_BADGE: SymbolShape[] = ['circle', 'square', 'triangle', 'text']

function initialSymbolValues(legend: LegendDetail, symbol?: LegendSymbol, categoryId?: string): SymbolFormValues {
  if (symbol) {
    const { id: _id, legendId: _l, sortOrder: _s, updatedAt: _u, ...values } = symbol
    return { ...values, label: values.label ?? '' }
  }
  return {
    categoryId: categoryId ?? legend.categories[0]?.id ?? '',
    name: '',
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
}

function toAppearance(values: SymbolFormValues): SymbolAppearance {
  return {
    name: values.name || t('symbols.preview'),
    shape: values.shape,
    fillColor: /^#[0-9A-Fa-f]{6}$/.test(values.fillColor) ? values.fillColor : '#000000',
    strokeColor: /^#[0-9A-Fa-f]{6}$/.test(values.strokeColor) ? values.strokeColor : '#000000',
    lineStyle: values.lineStyle ?? 'solid',
    strokeWidth: Number.isFinite(values.strokeWidth) ? values.strokeWidth : 1.5,
    label: values.label || null,
    number: values.number,
    size: Number.isFinite(values.size) && values.size > 0 ? values.size : 2,
    svgMarkup: values.svgMarkup,
  }
}

const nextSortOrder = (legend: LegendDetail, categoryId: string) =>
  Math.max(0, ...legend.symbols.filter((s) => s.categoryId === categoryId).map((s) => s.sortOrder)) + 1

type SymbolFormDialogProps = {
  open: boolean
  onClose: () => void
  legend: LegendDetail
  symbol?: LegendSymbol
  defaultCategoryId?: string
  onRequestDelete?: (symbol: LegendSymbol) => void
}

export function SymbolFormDialog(props: SymbolFormDialogProps) {
  const { open, onClose, symbol } = props
  return (
    <Dialog open={open} onClose={onClose} title={symbol ? t('symbols.editSymbol') : t('symbols.newSymbol')} size="lg">
      <SymbolForm {...props} />
    </Dialog>
  )
}

function SymbolForm({ onClose, legend, symbol, defaultCategoryId, onRequestDelete }: SymbolFormDialogProps) {
  const [values, setValues] = useState<SymbolFormValues>(() => initialSymbolValues(legend, symbol, defaultCategoryId))
  const [errors, setErrors] = useState<Errors>({})
  const create = useCreateSymbol()
  const update = useUpdateSymbol()
  const busy = create.isPending || update.isPending

  const set = <K extends keyof SymbolFormValues>(key: K, value: SymbolFormValues[K]) => {
    setValues((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: undefined }))
  }

  const numberInput = (key: 'strokeWidth' | 'size') => (event: ChangeEvent<HTMLInputElement>) => set(key, event.target.valueAsNumber)

  function setSvg(markup: string) {
    const clean = sanitizeSvg(markup)
    set('svgMarkup', clean)
    if (markup.trim() && !clean) setErrors((current) => ({ ...current, svgMarkup: 'validation.svgInvalid' }))
  }

  async function onSvgFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (file) setSvg(await file.text())
    event.target.value = ''
  }

  async function submit(asCopy = false) {
    const parsed = symbolInputSchema.safeParse(asCopy ? { ...values, name: `${values.name} ${t('common.copySuffix')}`.slice(0, 60) } : values)
    if (!parsed.success) {
      const next: Errors = {}
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof SymbolFormValues
        next[key] ??= issue.message as MessageKey
      }
      setErrors(next)
      return
    }
    const input = parsed.data
    try {
      if (symbol && !asCopy) await update.mutateAsync({ id: symbol.id, input })
      else await create.mutateAsync({ legendId: legend.id, input, sortOrder: nextSortOrder(legend, input.categoryId) })
      onClose()
    } catch {
      // the error toast is shown by the mutation; keep the form open so nothing is lost
    }
  }

  const err = (key: keyof SymbolFormValues) => (errors[key] ? t(errors[key]) : undefined)
  const appearance = toAppearance(values)
  const shape = values.shape
  const isLine = LINE.includes(shape)

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
      className="grid gap-6 lg:grid-cols-[1fr_15rem]"
    >
      {/* Preview first on phones, sticky column on desktop */}
      <section aria-label={t('symbols.preview')} className="order-first lg:order-last">
        <div className="grid grid-cols-2 gap-3 lg:sticky lg:top-0 lg:grid-cols-1">
          <figure>
            <SymbolPreview appearance={appearance} className="aspect-square w-full" />
            <figcaption className="mt-1 text-center text-xs text-muted">{t('symbols.previewPitch')}</figcaption>
          </figure>
          <figure>
            <SymbolPreview appearance={appearance} background="paper" className="aspect-square w-full border border-border" />
            <figcaption className="mt-1 text-center text-xs text-muted">{t('symbols.previewPaper')}</figcaption>
          </figure>
        </div>
      </section>

      <div className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('symbols.name')} value={values.name} maxLength={60} onChange={(e) => set('name', e.target.value)} error={err('name')} />
          <SelectField label={t('symbols.category')} value={values.categoryId} onChange={(e) => set('categoryId', e.target.value)} error={err('categoryId')}>
            {legend.categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </SelectField>
        </div>

        <fieldset>
          <legend className="mb-2 text-sm font-medium">{t('symbols.shape')}</legend>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
            {SYMBOL_SHAPES.map((option) => (
              <label
                key={option}
                className={cn(
                  'flex cursor-pointer flex-col items-center gap-1 rounded-lg border p-1.5 text-[11px] has-focus-visible:outline-2 has-focus-visible:outline-accent',
                  shape === option ? 'border-accent bg-accent-soft' : 'border-border hover:bg-surface-2',
                )}
              >
                <input type="radio" name="shape" value={option} checked={shape === option} onChange={() => set('shape', option)} className="sr-only" />
                <SymbolPreview
                  appearance={{ ...appearance, shape: option, size: 2, svgMarkup: option === 'custom_svg' ? values.svgMarkup : null, label: option === 'text' ? (values.label || 'A') : null, number: null }}
                  className="size-10"
                  title={t(`symbols.shapes.${option}`)}
                />
                {t(`symbols.shapes.${option}`)}
              </label>
            ))}
          </div>
        </fieldset>

        {shape === 'custom_svg' && (
          <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
            <span className="text-sm font-medium">{t('symbols.svg')}</span>
            <label className="inline-flex w-fit cursor-pointer items-center rounded-lg border border-border px-3 py-2 text-sm hover:bg-surface-2">
              {t('symbols.svgUpload')}
              <input type="file" accept=".svg,image/svg+xml" onChange={onSvgFile} className="sr-only" />
            </label>
            <TextArea
              label={t('symbols.svgPaste')}
              defaultValue={values.svgMarkup ?? ''}
              onBlur={(e) => setSvg(e.target.value)}
              className="font-mono text-xs"
              rows={3}
              error={err('svgMarkup')}
            />
          </div>
        )}

        {shape !== 'custom_svg' && (
          <div className="grid gap-4 sm:grid-cols-2">
            {!isLine && (
              <ColorField label={t('symbols.fillColor')} value={values.fillColor} onChange={(v) => set('fillColor', v)} error={err('fillColor')} />
            )}
            {(isLine || ['circle', 'square', 'triangle'].includes(shape)) && (
              <ColorField
                label={isLine ? t('symbols.lineColor') : t('symbols.strokeColor')}
                value={values.strokeColor}
                onChange={(v) => set('strokeColor', v)}
                error={err('strokeColor')}
              />
            )}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          {isLine && (
            <SelectField label={t('symbols.lineStyle')} value={values.lineStyle ?? 'solid'} onChange={(e) => set('lineStyle', e.target.value as SymbolFormValues['lineStyle'])}>
              {LINE_STYLES.map((style) => (
                <option key={style} value={style}>
                  {t(`symbols.lineStyles.${style}`)}
                </option>
              ))}
            </SelectField>
          )}
          {shape !== 'text' && shape !== 'custom_svg' && (
            <Field label={t('symbols.strokeWidth')} type="number" inputMode="decimal" min={0.5} max={10} step={0.5} value={Number.isFinite(values.strokeWidth) ? values.strokeWidth : ''} onChange={numberInput('strokeWidth')} error={err('strokeWidth')} />
          )}
          <Field label={t('symbols.size')} type="number" inputMode="decimal" min={0.3} max={12} step={0.1} value={Number.isFinite(values.size) ? values.size : ''} onChange={numberInput('size')} error={err('size')} />
        </div>
        {!isLine && <p className="-mt-2 text-xs text-muted">{t('symbols.sizeHint')}</p>}

        {WITH_BADGE.includes(shape) && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('symbols.label')} value={values.label ?? ''} maxLength={4} onChange={(e) => set('label', e.target.value)} error={err('label')} />
            {shape !== 'text' && (
              <Field
                label={t('symbols.number')}
                type="number"
                inputMode="numeric"
                min={0}
                max={99}
                value={values.number ?? ''}
                onChange={(e) => set('number', e.target.value === '' ? null : e.target.valueAsNumber)}
                error={err('number')}
              />
            )}
          </div>
        )}

        <TextArea label={t('symbols.description')} value={values.description} maxLength={500} onChange={(e) => set('description', e.target.value)} error={err('description')} rows={2} />
        <Toggle label={t('symbols.active')} checked={values.isActive} onChange={(v) => set('isActive', v)} />

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
          <div className="flex gap-2">
            {symbol && onRequestDelete && (
              <Button variant="ghost" className="text-danger" onClick={() => onRequestDelete(symbol)}>
                <Trash2 className="size-4" aria-hidden="true" />
                {t('common.delete')}
              </Button>
            )}
            {symbol && (
              <Button variant="ghost" onClick={() => void submit(true)} disabled={busy}>
                <Copy className="size-4" aria-hidden="true" />
                {t('common.duplicate')}
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? t('common.saving') : t('common.save')}
            </Button>
          </div>
        </div>
      </div>
    </form>
  )
}
