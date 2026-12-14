import { useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router'
import { z } from 'zod'
import { t, type MessageKey } from '@/i18n'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { Field } from '@/ui/Field'
import { Logo } from '@/ui/Logo'
import { Spinner } from '@/ui/Spinner'
import { useAuth } from './useAuth'

const loginSchema = z.object({
  email: z.email({ error: 'auth.invalidEmail' }),
  password: z.string().min(1, { error: 'auth.passwordRequired' }),
})

type FieldErrors = Partial<Record<'email' | 'password', MessageKey>>

export function LoginPage() {
  const { status, signIn } = useAuth()
  const location = useLocation()
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<MessageKey | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (status === 'loading') return <Spinner />
  if (status === 'signedIn' || status === 'local') {
    const from = (location.state as { from?: string } | null)?.from ?? '/'
    return <Navigate to={from} replace />
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const parsed = loginSchema.safeParse({ email: form.get('email'), password: form.get('password') })
    setFormError(null)
    if (!parsed.success) {
      const next: FieldErrors = {}
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as keyof FieldErrors
        next[field] ??= issue.message as MessageKey
      }
      setErrors(next)
      return
    }
    setErrors({})
    setSubmitting(true)
    const error = await signIn(parsed.data.email, parsed.data.password)
    setSubmitting(false)
    if (error) setFormError(error)
  }

  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <Card className="w-full max-w-sm p-6 sm:p-8">
        <Logo className="mb-6" />
        <h1 className="text-xl font-bold">{t('auth.title')}</h1>
        <p className="mt-1 mb-6 text-sm text-muted">{t('auth.subtitle')}</p>
        <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Field
            label={t('auth.email')}
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            error={errors.email && t(errors.email)}
          />
          <Field
            label={t('auth.password')}
            name="password"
            type="password"
            autoComplete="current-password"
            error={errors.password && t(errors.password)}
          />
          {formError && (
            <p role="alert" className="text-sm text-danger">
              {t(formError)}
            </p>
          )}
          <Button type="submit" size="lg" disabled={submitting}>
            {submitting ? t('auth.submitting') : t('auth.submit')}
          </Button>
        </form>
      </Card>
    </main>
  )
}
