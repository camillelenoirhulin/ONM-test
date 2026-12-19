// Petits morceaux communs aux pages de l'espace musicien·ne.
import Link from 'next/link';
import type { MemberCtx } from '@/lib/member';
import type { MyDate } from '@/lib/member-data';
import { dateTypeLabel } from '@/lib/catalog';
import { fmtDayLong } from '@/lib/utils';
import { StateBadge } from '@/components/ui';
import { answerAvailability } from '@/app/member-actions';

/** Champ caché qui identifie la personne auprès des actions (jeton du lien personnel ; rien sous /espace). */
export function Hidden({ ctx, next }: { ctx: MemberCtx; next?: string }) {
  return (
    <>
      {ctx.token ? <input type="hidden" name="token" value={ctx.token} /> : null}
      {next ? <input type="hidden" name="next" value={next} /> : null}
    </>
  );
}

/** Réponse en un geste : disponible / indisponible / à confirmer (F-DIS-03). */
export function AnswerRow({ ctx, dateId, current, next }: { ctx: MemberCtx; dateId: string; current: string | null; next: string }) {
  return (
    <form action={answerAvailability}>
      <Hidden ctx={ctx} next={next} />
      <input type="hidden" name="dateId" value={dateId} />
      <div className="answer-row" role="group" aria-label="Ta réponse">
        <button type="submit" name="answer" value="DISPONIBLE" className={`yes${current === 'DISPONIBLE' ? ' sel' : ''}`} aria-pressed={current === 'DISPONIBLE'}>
          ✓ Dispo
        </button>
        <button type="submit" name="answer" value="INDISPONIBLE" className={`no${current === 'INDISPONIBLE' ? ' sel' : ''}`} aria-pressed={current === 'INDISPONIBLE'}>
          ✕ Pas dispo
        </button>
        <button type="submit" name="answer" value="A_CONFIRMER" className={`maybe${current === 'A_CONFIRMER' ? ' sel' : ''}`} aria-pressed={current === 'A_CONFIRMER'}>
          ? À confirmer
        </button>
      </div>
    </form>
  );
}

export function DateCard({ ctx, d, next, showAnswer = true }: { ctx: MemberCtx; d: MyDate; next: string; showAnswer?: boolean }) {
  const { date, availability, assignment, state } = d;
  return (
    <article className="card">
      <div className="row between">
        <div>
          <strong>{fmtDayLong(date.date)}</strong>
          {date.startTime ? ` · ${date.startTime}` : ''}
        </div>
        <StateBadge state={state} />
      </div>
      <p style={{ margin: '.2rem 0' }}>
        {dateTypeLabel(date.type)} · {date.project.name}
        {date.status === 'ETUDE' || date.status === 'OPTION' ? <span className="badge gray" style={{ marginLeft: '.4rem' }}>{date.status === 'ETUDE' ? 'à l’étude' : 'en option'}</span> : null}
      </p>
      {(date.city || date.venue) && <p className="small muted">{[date.venue, date.city].filter(Boolean).join(' · ')}</p>}
      {assignment?.absence && <p className="badge warn">{assignment.absence === 'ABSENT' ? 'Absence déclarée' : 'Retard déclaré'}</p>}
      {showAnswer && availability && !assignment && <AnswerRow ctx={ctx} dateId={date.id} current={availability.answer} next={next} />}
      <p style={{ marginTop: '.5rem' }}>
        <Link href={`${ctx.base}/dates/${date.id}`}>Détails{assignment ? ' et feuille de route' : ''} →</Link>
      </p>
    </article>
  );
}
