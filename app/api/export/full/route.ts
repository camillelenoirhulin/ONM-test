// Export complet (F-EXP, §6 réversibilité) : membres, projets, dates, présences, programmes, notes de frais en CSV,
// et partitions classées par programme et par pièce. Administrateur uniquement, tracé.
// Volontairement exclus : RIB, jetons des liens personnels, mots de passe.
import { zipSync } from 'fflate';
import { db } from '@/lib/db';
import { currentPerson } from '@/lib/auth';
import { actorOf, can } from '@/lib/permissions';
import { audit } from '@/lib/audit';
import { toCsv } from '@/lib/csv';
import { getFile } from '@/lib/storage';
import { dateTypeLabel, expenseCategoryLabel, expenseStatusLabel, instrumentLabel, sectionLabel, statusLabel } from '@/lib/catalog';
import { fmtDuration, fullName, isoDay, safeFilename, splitCsv } from '@/lib/utils';
import { binary, forbidden, unauthorized } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_SCORE_BYTES = 400 * 1024 * 1024; // au-delà, les partitions sont listées mais pas incluses (mémoire du serveur)
const enc = (s: string) => new TextEncoder().encode(s);

export async function GET() {
  const me = await currentPerson();
  if (!me) return unauthorized();
  if (!can(actorOf(me), 'export.full')) return forbidden();
  const eid = me.ensembleId;

  const [people, projects, dates, programs, expenses, scores] = await Promise.all([
    db.person.findMany({ where: { ensembleId: eid, archivedAt: null }, orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }] }),
    db.project.findMany({ where: { ensembleId: eid }, orderBy: { name: 'asc' } }),
    db.projectDate.findMany({
      where: { ensembleId: eid },
      include: { project: true, availabilities: { include: { person: true } }, assignments: { include: { person: true } }, invitations: { include: { inviter: true } } },
      orderBy: { date: 'asc' },
    }),
    db.program.findMany({ where: { ensembleId: eid }, include: { items: { include: { piece: { include: { scores: true } } }, orderBy: { position: 'asc' } } }, orderBy: { name: 'asc' } }),
    db.expense.findMany({ where: { ensembleId: eid }, include: { person: true }, orderBy: { expenseDate: 'asc' } }),
    db.scoreFile.findMany({ where: { ensembleId: eid, kind: { not: 'FULL' } }, include: { piece: true } }),
  ]);
  const pname = new Map(projects.map((p) => [p.id, p.name]));

  const files: Record<string, Uint8Array> = {};
  files['membres.csv'] = enc(
    toCsv([
      ['Nom', 'Prénom', 'E-mail', 'Téléphone', 'Adresse', 'Instruments', 'Musicien·ne', 'Rôle musicien', 'Staff', 'Rôles staff', 'Administrateur', 'Régime', 'Infos pratiques'],
      ...people.map((p) => [p.lastName, p.firstName, p.email ?? '', p.phone ?? '', p.address ?? '', splitCsv(p.instruments).map(instrumentLabel).join(', '), p.isMusician, p.musicianRole, p.isStaff, p.staffRoles, p.isAdmin, p.dietary ?? '', p.practicalInfo ?? '']),
    ]),
  );
  files['projets.csv'] = enc(toCsv([['Projet', 'Description', 'Disposition', 'Quota d’invitations'], ...projects.map((p) => [p.name, p.description ?? '', p.defaultLayout, p.inviteQuota])]));
  files['dates.csv'] = enc(
    toCsv([
      ['Projet', 'Date', 'Heure', 'Type', 'Statut', 'Ville', 'Lieu', 'Commentaire'],
      ...dates.map((d) => [d.project.name, isoDay(d.date), d.startTime ?? '', dateTypeLabel(d.type), statusLabel(d.status), d.city ?? '', d.venue ?? '', d.comment ?? '']),
    ]),
  );
  const presences: (string | boolean | null)[][] = [['Projet', 'Date', 'Nom', 'Prénom', 'Disponibilité', 'Affecté·e', 'Section', 'Place', 'Absence']];
  for (const d of dates) {
    const people2 = new Map<string, { name: [string, string]; answer: string; a?: (typeof d.assignments)[number] }>();
    for (const av of d.availabilities) people2.set(av.personId, { name: [av.person.lastName, av.person.firstName], answer: av.answer ?? 'sans réponse' });
    for (const a of d.assignments) people2.set(a.personId, { name: [a.person.lastName, a.person.firstName], answer: people2.get(a.personId)?.answer ?? '', a });
    for (const v of people2.values()) presences.push([d.project.name, isoDay(d.date), v.name[0], v.name[1], v.answer, !!v.a, v.a ? sectionLabel(v.a.sectionKey) : '', v.a?.seat ?? '', v.a?.absence ?? '']);
  }
  files['presences.csv'] = enc(toCsv(presences));
  files['invitations.csv'] = enc(toCsv([['Projet', 'Date', 'Invité·e', 'Invité·e par'], ...dates.flatMap((d) => d.invitations.map((i) => [d.project.name, isoDay(d.date), i.guestName, fullName(i.inviter)]))]));
  files['programmes.csv'] = enc(
    toCsv([
      ['Programme', 'Projet', 'Ordre', 'Pièce', 'Compositeur·rice', 'Durée'],
      ...programs.flatMap((pr) => pr.items.map((it, i) => [pr.name, pr.projectId ? (pname.get(pr.projectId) ?? '') : '', i + 1, it.piece.title, it.piece.composer ?? '', fmtDuration(it.piece.durationSec)])),
    ]),
  );
  files['notes-de-frais.csv'] = enc(
    toCsv([
      ['Date', 'Nom', 'Catégorie', 'Description', 'Montant (€)', 'Statut', 'Projet'],
      ...expenses.map((e) => [isoDay(e.expenseDate), e.person.archivedAt ? 'Profil archivé' : fullName(e.person), expenseCategoryLabel(e.category), e.description, (e.amountCents / 100).toFixed(2).replace('.', ','), expenseStatusLabel(e.status), e.projectId ? (pname.get(e.projectId) ?? '') : '']),
    ]),
  );

  // partitions : programme / pièce / fichier ; les pièces sans programme vont dans « hors-programme »
  const placed = new Map<string, string>(); // scoreId → dossier
  for (const pr of programs) for (const it of pr.items) for (const s of it.piece.scores) if (!placed.has(s.id)) placed.set(s.id, `${safeFilename(pr.name)}/${String(it.position).padStart(2, '0')}-${safeFilename(it.piece.title)}`);
  let total = 0;
  const skipped: string[] = [];
  const used = new Set<string>();
  for (const s of scores) {
    if (total + s.size > MAX_SCORE_BYTES) {
      skipped.push(s.originalName);
      continue;
    }
    try {
      const data = await getFile(s.storageKey);
      total += data.length;
      const dir = placed.get(s.id) ?? `hors-programme/${safeFilename(s.piece?.title ?? 'sans-piece')}`;
      let name = `partitions/${dir}/${safeFilename(s.originalName)}`;
      for (let n = 2; used.has(name); n++) name = `partitions/${dir}/${n}-${safeFilename(s.originalName)}`;
      used.add(name);
      files[name] = new Uint8Array(data);
    } catch {
      skipped.push(`${s.originalName} (illisible)`);
    }
  }
  files['LISEZ-MOI.txt'] = enc(
    [
      `Export complet du ${isoDay(new Date())}.`,
      'Les RIB, les liens personnels et les mots de passe ne sont pas inclus.',
      'Les CSV utilisent « ; » comme séparateur et s’ouvrent dans Excel.',
      skipped.length ? `\nPartitions non incluses (${skipped.length}) :\n${skipped.join('\n')}` : '',
    ].join('\n'),
  );

  await audit({ ensembleId: eid, actorId: me.id, action: 'export.full', meta: { scores: scores.length - skipped.length, skipped: skipped.length } });
  return binary(zipSync(files, { level: 0 }), { type: 'application/zip', filename: `export-complet-${isoDay(new Date())}.zip`, download: true });
}
