import { useEffect } from 'react'
import { Link, isRouteErrorResponse, useRouteError } from 'react-router'
import { t } from '@/i18n'
import { Button } from '@/ui/Button'
import { buttonClasses } from '@/ui/buttonClasses'
import { Card } from '@/ui/Card'
import { isStaleChunkError, reloadForNewVersion } from './staleChunk'

/** Shown when a route throws or does not exist. */
export function RouteError() {
  const error = useRouteError()
  const notFound = isRouteErrorResponse(error) && error.status === 404
  const stale = isStaleChunkError(error)
  if (!notFound && !stale) console.error(error)
  // a page of an older version: the open page has nothing unsaved any more, so load the new version
  useEffect(() => {
    if (stale) reloadForNewVersion()
  }, [stale])

  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <Card className="max-w-md p-6 text-center">
        <h1 className="text-xl font-bold">{notFound ? t('system.notFoundTitle') : t('system.errorTitle')}</h1>
        <p className="mt-2 text-muted">{notFound ? t('system.notFoundText') : t('system.errorText')}</p>
        <div className="mt-6 flex justify-center gap-2">
          {!notFound && (
            <Button variant="secondary" onClick={() => window.location.reload()}>
              {t('system.reload')}
            </Button>
          )}
          <Link to="/" className={buttonClasses()}>
            {t('system.backHome')}
          </Link>
        </div>
      </Card>
    </main>
  )
}
