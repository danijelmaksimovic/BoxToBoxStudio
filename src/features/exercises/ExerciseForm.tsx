import { useId, useState } from 'react'
import { Plus, X } from 'lucide-react'
import { t } from '@/i18n'
import type { FieldErrors } from '@/domain/exercise/schemas'
import { AGE_GROUPS, EQUIPMENT_SUGGESTIONS, type ExerciseCategory, type ExerciseFields, type LongTextField } from '@/domain/exercise/types'
import { normalizeText } from '@/domain/exercise/filters'
import { Field } from '@/ui/Field'
import { SelectField, TextArea } from '@/ui/form'

type FormProps = {
  fields: ExerciseFields
  errors: FieldErrors
  onChange: (patch: Partial<ExerciseFields>) => void
}

const errorText = (errors: FieldErrors, key: keyof ExerciseFields) => (errors[key] ? t(errors[key]) : undefined)

/** Number input that keeps "empty" as null. */
export function NumberField({
  label,
  value,
  onChange,
  error,
  decimal = false,
  min,
  max,
}: {
  label: string
  value: number | null
  onChange: (value: number | null) => void
  error?: string
  decimal?: boolean
  min?: number
  max?: number
}) {
  return (
    <Field
      label={label}
      type="number"
      inputMode={decimal ? 'decimal' : 'numeric'}
      step={decimal ? 0.5 : 1}
      min={min}
      max={max}
      value={value ?? ''}
      error={error}
      onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
    />
  )
}

/** List of short values (equipment, tags) as removable chips, with optional suggestions. */
export function ChipsInput({
  label,
  values,
  onChange,
  suggestions = [],
  maxLength,
  error,
}: {
  label: string
  values: string[]
  onChange: (values: string[]) => void
  suggestions?: readonly string[]
  maxLength: number
  error?: string
}) {
  const id = useId()
  const [draft, setDraft] = useState('')
  const has = (v: string) => values.some((x) => normalizeText(x) === normalizeText(v))
  const add = (raw: string) => {
    const value = raw.trim().slice(0, maxLength)
    if (value && !has(value)) onChange([...values, value])
    setDraft('')
  }
  const open = suggestions.filter((s) => !has(s))
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {values.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {values.map((v) => (
            <li key={v} className="inline-flex h-8 items-center gap-1 rounded-full bg-accent-soft pr-1 pl-3 text-sm text-accent">
              {v}
              <button
                type="button"
                aria-label={t('exercises.chips.remove', { name: v })}
                onClick={() => onChange(values.filter((x) => x !== v))}
                className="inline-flex size-6 items-center justify-center rounded-full hover:bg-surface"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <input
          id={id}
          value={draft}
          maxLength={maxLength}
          placeholder={t('exercises.chips.placeholder')}
          aria-invalid={error ? true : undefined}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault()
              add(draft)
            }
          }}
          onBlur={() => draft && add(draft)}
          className="h-11 min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 placeholder:text-muted"
        />
        <button type="button" onClick={() => add(draft)} className="h-11 shrink-0 rounded-lg border border-border px-3 text-sm hover:bg-surface-2">
          {t('exercises.chips.add')}
        </button>
      </div>
      {open.length > 0 && (
        <div className="flex flex-wrap gap-1.5" aria-label={t('exercises.chips.suggestions')}>
          {open.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => add(s)}
              className="inline-flex h-8 items-center gap-1 rounded-full border border-dashed border-border px-2.5 text-xs text-muted hover:border-accent hover:text-accent"
            >
              <Plus className="size-3" aria-hidden="true" />
              {s}
            </button>
          ))}
        </div>
      )}
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  )
}

function LongText({ name, fields, errors, onChange }: FormProps & { name: LongTextField }) {
  return (
    <TextArea
      label={t(`exercises.fields.${name}`)}
      value={fields[name]}
      maxLength={5000}
      error={errorText(errors, name)}
      onChange={(e) => onChange({ [name]: e.target.value })}
      className="field-sizing-content max-h-96"
    />
  )
}

export function DescriptionPanel(props: FormProps & { categories: ExerciseCategory[] }) {
  const { fields, errors, onChange, categories } = props
  const ageList = useId()
  return (
    <div className="flex flex-col gap-5">
      {errors.title && (
        <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">
          {t('exercises.titleLabel')}: {t(errors.title)}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label={t('exercises.fields.category')} value={fields.categoryId ?? ''} onChange={(e) => onChange({ categoryId: e.target.value || null })}>
          <option value="">{t('exercises.noCategory')}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
        <Field
          label={t('exercises.fields.ageGroup')}
          list={ageList}
          maxLength={30}
          value={fields.ageGroup}
          error={errorText(errors, 'ageGroup')}
          onChange={(e) => onChange({ ageGroup: e.target.value })}
        />
        <datalist id={ageList}>
          {AGE_GROUPS.map((a) => (
            <option key={a} value={a} />
          ))}
        </datalist>
      </div>
      <LongText {...props} name="objective" />
      <LongText {...props} name="instructions" />
      <LongText {...props} name="coachingPoints" />
      <LongText {...props} name="variations" />
      <LongText {...props} name="progressions" />
      <ChipsInput label={t('exercises.fields.tags')} values={fields.tags} maxLength={30} error={errorText(errors, 'tags')} onChange={(tags) => onChange({ tags })} />
      <LongText {...props} name="notes" />
    </div>
  )
}

export function OrganizationPanel(props: FormProps) {
  const { fields, errors, onChange } = props
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-4">
        <NumberField label={t('exercises.fields.playersMin')} min={1} max={60} value={fields.playersMin} error={errorText(errors, 'playersMin')} onChange={(playersMin) => onChange({ playersMin })} />
        <NumberField label={t('exercises.fields.playersMax')} min={1} max={60} value={fields.playersMax} error={errorText(errors, 'playersMax')} onChange={(playersMax) => onChange({ playersMax })} />
        <NumberField label={t('exercises.fields.duration')} min={1} max={300} value={fields.durationMin} error={errorText(errors, 'durationMin')} onChange={(durationMin) => onChange({ durationMin })} />
        <div />
        <NumberField decimal label={t('exercises.fields.areaLength')} min={1} max={120} value={fields.areaLengthM} error={errorText(errors, 'areaLengthM')} onChange={(areaLengthM) => onChange({ areaLengthM })} />
        <NumberField decimal label={t('exercises.fields.areaWidth')} min={1} max={120} value={fields.areaWidthM} error={errorText(errors, 'areaWidthM')} onChange={(areaWidthM) => onChange({ areaWidthM })} />
      </div>
      <ChipsInput
        label={t('exercises.fields.equipment')}
        values={fields.equipment}
        suggestions={EQUIPMENT_SUGGESTIONS}
        maxLength={40}
        error={errorText(errors, 'equipment')}
        onChange={(equipment) => onChange({ equipment })}
      />
      <LongText {...props} name="organization" />
    </div>
  )
}
