import { Database } from 'lucide-react'
import { t } from '@/i18n'
import { Card } from '@/ui/Card'
import { EmptyState } from '@/ui/EmptyState'

/** Shown instead of data modules in local preview mode (no Supabase configured). */
export function RequiresDatabase() {
  return (
    <Card>
      <EmptyState
        icon={<Database className="size-10" aria-hidden="true" />}
        title={t('database.requiredTitle')}
        description={t('database.requiredText')}
      />
    </Card>
  )
}
