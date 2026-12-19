// Tâche planifiée (à appeler toutes les 10–15 minutes par cron : `npm run tick` ou GET /api/tick avec le secret).
// - annonces programmées (F-COM-04) ;
// - relance des non-répondant·e·s (F-DIS-02) ;
// - rappels J-7 / J-1 aux affecté·e·s (F-DIS-10) ;
// - archivages échus (F-MEM-08) et purge des données conservées (F-MEM-09) ;
// - nettoyage des sessions expirées, reprise des tâches interrompues.
import { db } from './db';
import { notify } from './notify';
import { publishAnnouncement } from './announcements';
import { processArchive, purgeExpiredRetention } from './archive';
import { requeueStale } from './jobs';
import { addDays, fmtDay, today } from './utils';
import { dateTypeLabel } from './catalog';

export async function runTick(): Promise<Record<string, number>> {
  const now = new Date();
  const t = today();
  const res: Record<string, number> = {};

  // 1. annonces programmées
  const due = await db.announcement.findMany({ where: { sentAt: null, publishAt: { lte: now } } });
  for (const a of due) await publishAnnouncement(a.id);
  res.annoncesEnvoyees = due.length;

  // 2. relances : demande sans réponse depuis 3 jours, au plus 3 relances, date à venir et non annulée
  const threeDays = new Date(now.getTime() - 3 * 86400000);
  const pending = await db.availability.findMany({
    where: {
      answer: null,
      remindCount: { lt: 3 },
      OR: [{ remindedAt: null, requestedAt: { lt: threeDays } }, { remindedAt: { lt: threeDays } }],
      date: { date: { gte: t }, status: { not: 'ANNULEE' } },
      person: { archivedAt: null },
    },
    include: { date: { include: { project: true } } },
  });
  const byPerson = new Map<string, typeof pending>();
  for (const p of pending) byPerson.set(p.personId, [...(byPerson.get(p.personId) ?? []), p]);
  for (const [personId, list] of byPerson) {
    const ensembleId = list[0].ensembleId;
    await notify([personId], {
      ensembleId,
      kind: 'AVAILABILITY_REMINDER',
      title: `Relance : ${list.length} disponibilité${list.length > 1 ? 's' : ''} à confirmer`,
      body: list
        .slice(0, 6)
        .map((a) => `${fmtDay(a.date.date)} — ${a.date.project.name}`)
        .join('\n'),
      href: '/',
      email: true,
    });
    await db.availability.updateMany({ where: { id: { in: list.map((l) => l.id) } }, data: { remindedAt: now, remindCount: { increment: 1 } } });
  }
  res.relances = byPerson.size;

  // 3. rappels J-7 / J-1 pour les dates validées
  let reminders = 0;
  for (const [kind, offset] of [['J7', 7], ['J1', 1]] as const) {
    const target = addDays(t, offset);
    const dayStart = new Date(target.getTime() - 12 * 3600000);
    const dayEnd = new Date(target.getTime() + 12 * 3600000 - 1);
    const assignments = await db.assignment.findMany({
      where: { date: { date: { gte: dayStart, lte: dayEnd }, status: 'VALIDEE' }, person: { archivedAt: null } },
      include: { date: { include: { project: true } } },
    });
    for (const a of assignments) {
      try {
        await db.reminderLog.create({ data: { dateId: a.dateId, personId: a.personId, kind } });
      } catch {
        continue; // déjà envoyé
      }
      await notify([a.personId], {
        ensembleId: a.ensembleId,
        kind: 'REMINDER',
        title: `${kind === 'J7' ? 'Dans 7 jours' : 'Demain'} : ${dateTypeLabel(a.date.type)} — ${a.date.project.name}`,
        body: `${fmtDay(a.date.date)}${a.date.startTime ? ` à ${a.date.startTime}` : ''}${a.date.city ? ` · ${a.date.city}` : ''}`,
        href: `/dates/${a.dateId}`,
        email: true,
      });
      reminders++;
    }
  }
  res.rappels = reminders;

  // 4. archivages échus + purge
  const dueArchives = await db.archiveRequest.findMany({ where: { status: 'PENDING', dueAt: { lte: now } } });
  let archived = 0;
  for (const r of dueArchives) {
    try {
      await processArchive(r.id, null);
      archived++;
    } catch (e) {
      console.error('[tick] archivage impossible', r.id, e);
    }
  }
  res.archivages = archived;
  res.purges = await purgeExpiredRetention();

  // 5. ménage
  res.sessionsSupprimees = (await db.session.deleteMany({ where: { expiresAt: { lt: now } } })).count;
  res.tachesRelancees = await requeueStale();
  return res;
}
