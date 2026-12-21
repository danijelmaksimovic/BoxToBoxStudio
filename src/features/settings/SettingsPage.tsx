import { Monitor, Moon, Sun } from 'lucide-react'
import { t, type MessageKey } from '@/i18n'
import { cn } from '@/lib/cn'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { PageHeader } from '@/ui/PageHeader'
import { useAuth } from '@/app/auth/useAuth'
import { useTheme } from '@/app/theme/useTheme'
import { useInstall } from '@/app/pwa/install'
import type { ThemePreference } from '@/app/theme/theme'

const THEME_OPTIONS: { value: ThemePreference; label: MessageKey; icon: typeof Sun }[] = [
  { value: 'system', label: 'settings.themeSystem', icon: Monitor },
  { value: 'light', label: 'settings.themeLight', icon: Sun },
  { value: 'dark', label: 'settings.themeDark', icon: Moon },
]

export function SettingsPage() {
  const { preference, setPreference } = useTheme()
  const { status, session, signOut } = useAuth()
  const install = useInstall()

  return (
    <>
      <PageHeader title={t('settings.title')} />
      <div className="flex max-w-2xl flex-col gap-4">
        <Card className="p-5">
          <h2 className="mb-1 font-semibold">{t('settings.appearance')}</h2>
          <fieldset>
            <legend className="mb-3 text-sm text-muted">{t('settings.theme')}</legend>
            <div className="grid grid-cols-3 gap-2">
              {THEME_OPTIONS.map(({ value, label, icon: Icon }) => (
                <label
                  key={value}
                  className={cn(
                    'flex cursor-pointer flex-col items-center gap-2 rounded-lg border p-3 text-sm font-medium transition-colors has-focus-visible:outline-2 has-focus-visible:outline-accent',
                    preference === value ? 'border-accent bg-accent-soft' : 'border-border hover:bg-surface-2',
                  )}
                >
                  <input
                    type="radio"
                    name="theme"
                    value={value}
                    checked={preference === value}
                    onChange={() => setPreference(value)}
                    className="sr-only"
                  />
                  <Icon className="size-5" aria-hidden="true" />
                  {t(label)}
                </label>
              ))}
            </div>
          </fieldset>
        </Card>

        <Card className="p-5">
          <h2 className="mb-3 font-semibold">{t('settings.account')}</h2>
          {status === 'local' ? (
            <p className="text-sm text-muted">{t('settings.localMode')}</p>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm">{t('settings.signedInAs', { email: session?.user.email ?? '' })}</p>
              <Button variant="secondary" onClick={() => void signOut()}>
                {t('settings.signOut')}
              </Button>
            </div>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="mb-1 font-semibold">{t('settings.install')}</h2>
          {install.state === 'installed' ? (
            <p className="text-sm text-muted">{t('settings.installed')}</p>
          ) : (
            <>
              <p className="mb-3 text-sm text-muted">{t('settings.installText')}</p>
              {install.state === 'available' ? (
                <Button onClick={() => void install.install()}>{t('settings.installButton')}</Button>
              ) : (
                <p className="text-sm">{t(install.state === 'ios' ? 'settings.installIos' : 'settings.installUnavailable')}</p>
              )}
            </>
          )}
          {status === 'signedIn' && <p className="mt-3 text-sm text-muted">{t('settings.offlineData')}</p>}
        </Card>

        <Card className="p-5">
          <h2 className="mb-1 font-semibold">{t('settings.about')}</h2>
          <p className="text-sm text-muted">
            {t('app.name')} – {t('app.tagline')}
            <br />
            {t('settings.version', { version: __APP_VERSION__ })}
          </p>
        </Card>
      </div>
    </>
  )
}
