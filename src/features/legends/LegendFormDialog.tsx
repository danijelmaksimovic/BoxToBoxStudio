import { useState } from 'react'
import { t, type MessageKey } from '@/i18n'
import { legendInputSchema, type LegendInput } from '@/domain/legend/schemas'
import { Button } from '@/ui/Button'
import { Dialog } from '@/ui/Dialog'
import { Field } from '@/ui/Field'
import { TextArea } from '@/ui/form'

type LegendFormDialogProps = {
  open: boolean
  title: string
  initial: LegendInput
  submitLabel: string
  onSubmit: (input: LegendInput) => Promise<unknown>
  onClose: () => void
}

/** Name + description form, used for create, edit and duplicate. */
export function LegendFormDialog({ open, title, ...rest }: LegendFormDialogProps) {
  return (
    <Dialog open={open} onClose={rest.onClose} title={title} size="sm">
      <LegendForm {...rest} />
    </Dialog>
  )
}

function LegendForm({ initial, submitLabel, onSubmit, onClose }: Omit<LegendFormDialogProps, 'open' | 'title'>) {
  const [values, setValues] = useState(initial)
  const [errors, setErrors] = useState<Partial<Record<keyof LegendInput, MessageKey>>>({})
  const [busy, setBusy] = useState(false)

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={async (event) => {
        event.preventDefault()
        const parsed = legendInputSchema.safeParse(values)
        if (!parsed.success) {
          const next: typeof errors = {}
          for (const issue of parsed.error.issues) next[issue.path[0] as keyof LegendInput] ??= issue.message as MessageKey
          setErrors(next)
          return
        }
        setBusy(true)
        try {
          await onSubmit(parsed.data)
          onClose()
        } catch {
          // toast already shown; keep the dialog open
        } finally {
          setBusy(false)
        }
      }}
    >
      <Field
        label={t('common.name')}
        value={values.name}
        maxLength={80}
        autoFocus
        onChange={(e) => setValues({ ...values, name: e.target.value })}
        error={errors.name && t(errors.name)}
      />
      <TextArea
        label={t('common.description')}
        value={values.description}
        maxLength={500}
        rows={3}
        onChange={(e) => setValues({ ...values, description: e.target.value })}
        error={errors.description && t(errors.description)}
      />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? t('common.saving') : submitLabel}
        </Button>
      </div>
    </form>
  )
}
