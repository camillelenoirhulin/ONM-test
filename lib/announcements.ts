// Annonces officielles (F-COM-01, F-COM-04) : ciblage par projet, par date ou par pupitre, suivi de lecture.
import type { Announcement, Person } from '@prisma/client';
import { db } from './db';
import { notify } from './notify';
import { pupitreOfPerson } from './catalog';

export async function recipientsOf(a: Pick<Announcement, 'ensembleId' | 'targetKind' | 'targetId'>): Promise<Person[]> {
  const musicians = await db.person.findMany({ where: { ensembleId: a.ensembleId, archivedAt: null, isMusician: true } });
  if (a.targetKind === 'PUPITRE') return musicians.filter((p) => pupitreOfPerson(p) === a.targetId);
  if (a.targetKind === 'PROJECT' && a.targetId) {
    const dates = await db.projectDate.findMany({ where: { projectId: a.targetId, ensembleId: a.ensembleId }, select: { id: true } });
    const ids = dates.map((d) => d.id);
    const [av, as] = await Promise.all([
      db.availability.findMany({ where: { dateId: { in: ids } }, select: { personId: true } }),
      db.assignment.findMany({ where: { dateId: { in: ids } }, select: { personId: true } }),
    ]);
    const set = new Set([...av, ...as].map((x) => x.personId));
    return musicians.filter((p) => set.has(p.id));
  }
  if (a.targetKind === 'DATE' && a.targetId) {
    const [av, as] = await Promise.all([
      db.availability.findMany({ where: { dateId: a.targetId }, select: { personId: true } }),
      db.assignment.findMany({ where: { dateId: a.targetId }, select: { personId: true } }),
    ]);
    const set = new Set([...av, ...as].map((x) => x.personId));
    return musicians.filter((p) => set.has(p.id));
  }
  return musicians;
}

/** Envoie l'annonce : notification dans l'application + e-mail. Idempotent (sentAt). */
export async function publishAnnouncement(id: string): Promise<number> {
  const a = await db.announcement.findUnique({ where: { id } });
  if (!a || a.sentAt) return 0;
  await db.announcement.update({ where: { id }, data: { sentAt: new Date() } });
  const people = await recipientsOf(a);
  return notify(
    people.map((p) => p.id),
    { ensembleId: a.ensembleId, kind: 'ANNOUNCEMENT', title: a.title, body: a.body.slice(0, 400), href: '/annonces', email: true },
  );
}

/** Une annonce est visible d'une personne si elle est envoyée et qu'elle fait partie des destinataires. */
export async function announcementsFor(person: Person) {
  const sent = await db.announcement.findMany({
    where: { ensembleId: person.ensembleId, sentAt: { not: null } },
    orderBy: { sentAt: 'desc' },
    take: 60,
    include: { reads: { where: { personId: person.id } } },
  });
  const out = [];
  for (const a of sent) {
    if (a.targetKind === 'ALL') {
      out.push(a);
      continue;
    }
    const r = await recipientsOf(a);
    if (r.some((p) => p.id === person.id)) out.push(a);
  }
  return out;
}
