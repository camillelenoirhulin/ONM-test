// Équipes, états des personnes et chaises à combler (F-DIS-04, F-DIS-07).
import type { Assignment, Availability, Person, Project, ProjectDate } from '@prisma/client';
import { db } from './db';
import { resolveTargets, SECTIONS, type PersonState } from './catalog';

export function personState(a: Pick<Assignment, 'id'> | null | undefined, av: Pick<Availability, 'answer'> | null | undefined): PersonState {
  if (a) return 'AFFECTE';
  if (!av) return 'NON_SOLLICITE';
  if (av.answer === 'DISPONIBLE') return 'DISPONIBLE';
  if (av.answer === 'INDISPONIBLE') return 'INDISPONIBLE';
  if (av.answer === 'A_CONFIRMER') return 'A_CONFIRMER';
  return 'EN_ATTENTE';
}

export type SectionFill = 'COMPLET' | 'PARTIEL' | 'VIDE' | 'SANS_CIBLE';
export function sectionFill(target: number, assigned: number): SectionFill {
  if (target <= 0) return 'SANS_CIBLE';
  if (assigned >= target) return 'COMPLET';
  return assigned === 0 ? 'VIDE' : 'PARTIEL';
}
export const FILL_LABEL: Record<SectionFill, string> = { COMPLET: 'Complet', PARTIEL: 'Partiel', VIDE: 'Vide', SANS_CIBLE: '—' };

export interface DateFill {
  targets: Record<string, number>;
  assigned: Record<string, number>;
  missing: number; // somme des chaises à combler
  targetTotal: number;
}

export function computeFill(
  project: Pick<Project, 'defaultLayout' | 'targetsJson'>,
  date: Pick<ProjectDate, 'layout' | 'targetsJson'>,
  assignments: Pick<Assignment, 'sectionKey' | 'absence'>[],
): DateFill {
  const targets = resolveTargets(project, date);
  const assigned: Record<string, number> = {};
  for (const a of assignments) {
    // une absence déclarée libère la chaise (F-DIS-09)
    if (a.absence === 'ABSENT') continue;
    assigned[a.sectionKey] = (assigned[a.sectionKey] ?? 0) + 1;
  }
  let missing = 0;
  let targetTotal = 0;
  for (const s of SECTIONS) {
    const t = targets[s.key] ?? 0;
    targetTotal += t;
    missing += Math.max(0, t - (assigned[s.key] ?? 0));
  }
  return { targets, assigned, missing, targetTotal };
}

/** Prochaine place libre dans une section : « solo » si l'effectif cible est 1, sinon le plus petit numéro libre. */
export function nextSeat(existing: (string | null)[], target: number): string {
  if (target === 1 && !existing.length) return 'solo';
  const used = new Set(existing.map((s) => s ?? ''));
  for (let i = 1; i < 500; i++) if (!used.has(String(i))) return String(i);
  return String(existing.length + 1);
}

/** Candidat·e·s d'une section : personnes de l'annuaire dont un instrument correspond. */
export function canPlaySection(person: Pick<Person, 'instruments' | 'mainInstrument'>, sectionInstrument: string): boolean {
  const list = (person.instruments || '').split(',').map((s) => s.trim());
  if (person.mainInstrument) list.push(person.mainInstrument);
  return list.includes(sectionInstrument);
}

/** Ordre de tri des candidat·e·s : les plus prometteurs d'abord. */
export const STATE_ORDER: PersonState[] = ['DISPONIBLE', 'A_CONFIRMER', 'NON_SOLLICITE', 'EN_ATTENTE', 'INDISPONIBLE', 'AFFECTE'];

/** Dates (non annulées, à venir) dont l'équipe n'est pas complète — compteur F-PRJ-06. */
export async function datesWithoutFullTeam(ensembleId: string, dates: (ProjectDate & { project: Project })[]) {
  if (!dates.length) return [];
  const assignments = await db.assignment.findMany({ where: { ensembleId, dateId: { in: dates.map((d) => d.id) } } });
  return dates.filter((d) => {
    const fill = computeFill(d.project, d, assignments.filter((a) => a.dateId === d.id));
    return fill.targetTotal > 0 && fill.missing > 0;
  });
}
