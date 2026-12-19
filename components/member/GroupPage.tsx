import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { GROUPS, groupLabel, groupOfPerson, instrumentLabel } from '@/lib/catalog';
import { personState } from '@/lib/team';
import { dateTypeLabel } from '@/lib/catalog';
import { fmtShort, fullName, splitCsv, today } from '@/lib/utils';
import { Empty, StateBadge } from '@/components/ui';
import type { MemberPageProps } from './route';

/** Chef·fe de pupitre (F-MEM, rôle CHEF_PUPITRE) : qui a répondu dans mon groupe, sans coordonnées. */
export async function GroupPage({ ctx }: MemberPageProps) {
  const me = ctx.person;
  if (me.musicianRole !== 'CHEF_PUPITRE') notFound();
  const group = groupOfPerson(me);
  const label = GROUPS.some((g) => g.key === group) ? groupLabel(group) : group;
  const everyone = await db.person.findMany({ where: { ensembleId: me.ensembleId, archivedAt: null, isMusician: true }, orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }] });
  const members = everyone.filter((p) => groupOfPerson(p) === group);
  const ids = members.map((m) => m.id);

  const dates = await db.projectDate.findMany({
    where: {
      ensembleId: me.ensembleId,
      status: { not: 'ANNULEE' },
      date: { gte: today() },
      OR: [{ availabilities: { some: { personId: { in: ids } } } }, { assignments: { some: { personId: { in: ids } } } }],
    },
    include: { project: true, availabilities: { where: { personId: { in: ids } } }, assignments: { where: { personId: { in: ids } } } },
    orderBy: { date: 'asc' },
    take: 6,
  });

  return (
    <>
      <header className="mhead">
        <h1>Mon pupitre · {label}</h1>
        <p className="muted">{members.length} musicien·ne{members.length > 1 ? 's' : ''}. Tu vois les réponses de ton groupe, pas leurs coordonnées.</p>
      </header>
      {dates.length === 0 ? (
        <Empty>Aucune date à venir avec des demandes pour ton groupe.</Empty>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Nom</th>
                {dates.map((d) => (
                  <th key={d.id} title={`${d.project.name} — ${dateTypeLabel(d.type)}`}>
                    {fmtShort(d.date)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id}>
                  <td>
                    {fullName(m)}
                    <div className="small muted">{splitCsv(m.instruments).map(instrumentLabel).join(', ')}</div>
                  </td>
                  {dates.map((d) => (
                    <td key={d.id}>
                      <StateBadge state={personState(d.assignments.find((a) => a.personId === m.id) ?? null, d.availabilities.find((a) => a.personId === m.id) ?? null)} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
