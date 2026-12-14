import { Construction } from 'lucide-react'
import { t, type MessageKey } from '@/i18n'
import { Card } from '@/ui/Card'
import { EmptyState } from '@/ui/EmptyState'
import { PageHeader } from '@/ui/PageHeader'

type ModulePlaceholderProps = { title: MessageKey; description: MessageKey; phase: number }

/** Temporary page for modules that are built in later phases. */
export function ModulePlaceholder({ title, description, phase }: ModulePlaceholderProps) {
  return (
    <>
      <PageHeader title={t(title)} />
      <Card>
        <EmptyState
          icon={<Construction className="size-10" aria-hidden="true" />}
          title={t('placeholder.comingInPhase', { phase })}
          description={t(description)}
        />
      </Card>
    </>
  )
}
