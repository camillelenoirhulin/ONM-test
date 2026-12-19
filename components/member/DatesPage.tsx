import Link from 'next/link';
import { myDates } from '@/lib/member-data';
import { Empty, Flash, pick } from '@/components/ui';
import { DateCard } from './parts';
import type { MemberPageProps } from './route';

export async function DatesPage({ ctx, sp }: MemberPageProps) {
  const past = pick(sp, 'passees') === '1';
  const dates = await myDates(ctx.person, { past });
  return (
    <>
      <header className="mhead">
        <h1>{past ? 'Mes dates passées' : 'Mes dates'}</h1>
        <p className="muted">
          {past ? <Link href={`${ctx.base}/dates`}>← Dates à venir</Link> : <Link href={`${ctx.base}/dates?passees=1`}>Voir les dates passées</Link>}
          {' · '}
          <a href={`/api/cal/${ctx.token ?? 'me'}`}>Ajouter à mon agenda (.ics)</a>
        </p>
      </header>
      <Flash sp={sp} />
      {dates.length === 0 ? (
        <Empty>{past ? 'Aucune date passée.' : 'Aucune date pour l’instant. Tu seras prévenu·e dès qu’une demande de disponibilité t’arrive.'}</Empty>
      ) : (
        dates.map((d) => <DateCard key={d.date.id} ctx={ctx} d={d} next="/dates" showAnswer={!past} />)
      )}
    </>
  );
}
