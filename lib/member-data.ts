// Données de l'espace musicien·ne : mes dates, mes tâches, quotas d'invitation.
import type { Assignment, Availability, Person, Project, ProjectDate } from '@prisma/client';
import { db } from './db';
import { sign, verifySignature } from './crypto';
import { announcementsFor } from './announcements';
import { addDays, today } from './utils';
import { personState } from './team';
import type { PersonState } from './catalog';

export interface MyDate {
  date: ProjectDate & { project: Project };
  availability: Availability | null;
  assignment: Assignment | null;
  state: PersonState;
}

/** Dates (non annulées) pour lesquelles la personne a reçu une demande ou une affectation. */
export async function myDates(person: Person, opts: { past?: boolean } = {}): Promise<MyDate[]> {
  const from = today();
  const rows = await db.projectDate.findMany({
    where: {
      ensembleId: person.ensembleId,
      status: { not: 'ANNULEE' },
      date: opts.past ? { lt: from } : { gte: from },
      OR: [{ availabilities: { some: { personId: person.id } } }, { assignments: { some: { personId: person.id } } }],
    },
    include: {
      project: true,
      availabilities: { where: { personId: person.id } },
      assignments: { where: { personId: person.id } },
    },
    orderBy: [{ date: opts.past ? 'desc' : 'asc' }, { startTime: 'asc' }],
    take: 200,
  });
  return rows.map(({ availabilities, assignments, ...date }) => {
    const availability = availabilities[0] ?? null;
    const assignment = assignments[0] ?? null;
    return { date, availability, assignment, state: personState(assignment, availability) };
  });
}

export function inviteQuota(args: { override?: number | null; date: Pick<ProjectDate, 'inviteQuota'>; project: Pick<Project, 'inviteQuota'> }): number {
  return Math.max(0, args.override ?? args.date.inviteQuota ?? args.project.inviteQuota);
}

export interface TodoItem {
  text: string;
  href: string; // relatif à la base de l'espace
  tone: 'warn' | 'info';
}

/** « Il reste quelque chose à faire » (F-STA-02) : ce qui attend une action de la personne. */
export async function todoItems(person: Person): Promise<TodoItem[]> {
  const items: TodoItem[] = [];
  const dates = await myDates(person);
  const waiting = dates.filter((d) => d.state === 'EN_ATTENTE');
  if (waiting.length) items.push({ text: `${waiting.length} demande${waiting.length > 1 ? 's' : ''} de disponibilité sans réponse`, href: '/dates', tone: 'warn' });
  const toConfirm = dates.filter((d) => d.state === 'A_CONFIRMER');
  if (toConfirm.length) items.push({ text: `${toConfirm.length} date${toConfirm.length > 1 ? 's' : ''} marquée${toConfirm.length > 1 ? 's' : ''} « à confirmer »`, href: '/dates', tone: 'info' });

  const anns = await announcementsFor(person);
  const unread = anns.filter((a) => a.reads.length === 0).length;
  if (unread) items.push({ text: `${unread} annonce${unread > 1 ? 's' : ''} non lue${unread > 1 ? 's' : ''}`, href: '/annonces', tone: 'info' });

  const refused = await db.expense.count({ where: { personId: person.id, status: 'REFUSEE' } });
  if (refused) items.push({ text: `${refused} note${refused > 1 ? 's' : ''} de frais refusée${refused > 1 ? 's' : ''} à corriger`, href: '/frais', tone: 'warn' });
  const drafts = await db.expense.count({ where: { personId: person.id, status: 'BROUILLON' } });
  if (drafts) items.push({ text: `${drafts} note${drafts > 1 ? 's' : ''} de frais en brouillon, à envoyer`, href: '/frais', tone: 'info' });

  if (!person.gdprConsentAt) items.push({ text: 'Confirmer le traitement de tes données (RGPD)', href: '/infos', tone: 'warn' });

  // assigné·e à une date qui approche sans feuille de route lue : on prévient simplement de sa présence
  const soon = dates.filter((d) => d.assignment && d.date.date <= addDays(today(), 7));
  if (soon.length) items.push({ text: `${soon.length} date${soon.length > 1 ? 's' : ''} cette semaine : feuille de route à consulter`, href: `/dates/${soon[0].date.id}`, tone: 'info' });
  return items;
}

// ---------- Feuille de route en PDF : URL signée pour la personne affectée (une heure) ----------

export function signedRoadmapUrl(dateId: string, personId: string): string {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `/api/roadmap/${dateId}?p=${personId}&e=${exp}&s=${sign(`roadmap:${dateId}:${personId}:${exp}`)}`;
}

export function verifyRoadmapSignature(dateId: string, personId: string, exp: string, sig: string): boolean {
  const e = Number(exp);
  if (!Number.isFinite(e) || e < Math.floor(Date.now() / 1000)) return false;
  return verifySignature(`roadmap:${dateId}:${personId}:${e}`, sig);
}
