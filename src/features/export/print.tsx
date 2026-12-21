import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { t } from '@/i18n'
import { LONG_TEXT_FIELDS } from '@/domain/exercise/types'
import { totalMinutes } from '@/domain/session/session'
import type { SessionDetail } from '@/domain/session/types'
import { formatSessionDate } from '@/features/sessions/format'
import { StaticBoard } from './boardSvg'
import { exerciseFacts, type ExerciseExport } from './facts'
import { printNode, usePrintContent } from './printStore'

/** Mounted once in the app: renders the print content outside the app and opens the print dialog. */
export function PrintHost() {
  const node = usePrintContent()
  useEffect(() => {
    if (!node) return
    const done = () => printNode(null)
    window.addEventListener('afterprint', done, { once: true })
    // let the browser lay the page out first
    const timer = window.setTimeout(() => window.print(), 100)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('afterprint', done)
    }
  }, [node])
  return node ? createPortal(<div className="print-root">{node}</div>, document.body) : null
}

function Brand({ kind }: { kind: string }) {
  return (
    <div className="print-brand">
      <span>BOX TO BOX</span>
      <span>{kind}</span>
    </div>
  )
}

function ExerciseBody({ e }: { e: ExerciseExport }) {
  return (
    <>
      <p className="print-meta">{exerciseFacts(e).join('  ·  ')}</p>
      <StaticBoard document={e.document} className="print-board" />
      {LONG_TEXT_FIELDS.map((key) =>
        e.fields[key].trim() ? (
          <section key={key} className="print-section">
            <h2>{t(`exercises.fields.${key}`)}</h2>
            <p>{e.fields[key].trim()}</p>
          </section>
        ) : null,
      )}
      {e.fields.equipment.length > 0 && (
        <section className="print-section">
          <h2>{t('exercises.fields.equipment')}</h2>
          <p>{e.fields.equipment.join(', ')}</p>
        </section>
      )}
    </>
  )
}

export function ExercisePrint({ e }: { e: ExerciseExport }) {
  return (
    <article className="print-doc">
      <Brand kind={t('export.exercise')} />
      <h1>{e.fields.title}</h1>
      <ExerciseBody e={e} />
    </article>
  )
}

export function SessionPrint({ session, categoryName }: { session: SessionDetail; categoryName: (id: string | null) => string | null }) {
  const f = session.fields
  const facts = [formatSessionDate(f.sessionDate), f.ageGroup, f.playerCount ? `${t('sessions.fields.playerCount')}: ${f.playerCount}` : ''].filter(Boolean)
  return (
    <div className="print-doc">
      <Brand kind={t('export.session')} />
      <h1>{f.title}</h1>
      <p className="print-meta">{facts.join('  ·  ')}</p>
      {f.objective.trim() && (
        <section className="print-section">
          <h2>{t('sessions.fields.objective')}</h2>
          <p>{f.objective.trim()}</p>
        </section>
      )}
      {f.notes.trim() && (
        <section className="print-section">
          <h2>{t('sessions.fields.notes')}</h2>
          <p>{f.notes.trim()}</p>
        </section>
      )}
      {session.items.length > 0 && (
        <section className="print-section">
          <h2>{t('sessions.exercisesTitle')}</h2>
          <table className="print-table">
            <tbody>
              {session.items.map((item, i) => (
                <tr key={item.id}>
                  <td>{i + 1}.</td>
                  <td>{item.snapshot.fields.title}</td>
                  <td>{categoryName(item.snapshot.fields.categoryId)}</td>
                  <td>{item.durationMin ? t('count.minutes', { count: item.durationMin }) : '–'}</td>
                </tr>
              ))}
              <tr className="print-total">
                <td />
                <td>{t('export.total')}</td>
                <td />
                <td>{t('count.minutes', { count: totalMinutes(session.items) })}</td>
              </tr>
            </tbody>
          </table>
        </section>
      )}
      {session.items.map((item, i) => (
        <article key={item.id} className="print-page">
          <Brand kind={t('export.session')} />
          <h1>
            {i + 1}. {item.snapshot.fields.title}
          </h1>
          {item.durationMin && (
            <p className="print-accent">
              {t('export.inSession')}: {t('count.minutes', { count: item.durationMin })}
            </p>
          )}
          {item.sessionNotes && (
            <p>
              {t('sessions.item.notes')}: {item.sessionNotes}
            </p>
          )}
          <ExerciseBody e={{ fields: { ...item.snapshot.fields, durationMin: null }, categoryName: categoryName(item.snapshot.fields.categoryId), document: item.snapshot.document }} />
        </article>
      ))}
    </div>
  )
}
