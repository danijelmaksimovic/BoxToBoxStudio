import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { t } from '@/i18n'
import { exerciseFieldErrors } from '@/domain/exercise/schemas'
import type { ExerciseCategory, ExerciseFields } from '@/domain/exercise/types'
import type { EditorPanel } from '@/features/board/editor/BoardEditor'
import { DescriptionPanel, OrganizationPanel } from './ExerciseForm'

export type ExerciseFormData = { fields: ExerciseFields; legendId: string | null }

/** Form state with live validation, shared by library, scratch and session exercises. */
export function useExerciseForm(initial: () => ExerciseFormData) {
  const [data, setData] = useState<ExerciseFormData>(initial)
  const errors = useMemo(() => exerciseFieldErrors(data.fields), [data.fields])
  const onChange = useCallback((patch: Partial<ExerciseFields>) => setData((d) => ({ ...d, fields: { ...d.fields, ...patch } })), [])
  return { data, setData, errors, onChange }
}

/** The form tabs next to the board; the attachments tab is left out when `attachments` is null. */
export function exercisePanels(form: ReturnType<typeof useExerciseForm>, categories: ExerciseCategory[], attachments: ReactNode | null): EditorPanel[] {
  const props = { fields: form.data.fields, errors: form.errors, onChange: form.onChange }
  const panels: EditorPanel[] = [
    { id: 'description', label: t('exercises.tabs.description'), content: <DescriptionPanel {...props} categories={categories} /> },
    { id: 'organization', label: t('exercises.tabs.organization'), content: <OrganizationPanel {...props} /> },
  ]
  if (attachments !== null) panels.push({ id: 'attachments', label: t('exercises.tabs.attachments'), content: attachments })
  return panels
}
