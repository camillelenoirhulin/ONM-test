// Notes de frais (F-FRA) : filtres, chargement avec nom du demandeur, transitions de statut, exports.
import type { Expense, Prisma } from '@prisma/client';
import { db } from './db';
import { sign, verifySignature } from './crypto';
import { expenseCategoryLabel, expenseStatusLabel } from './catalog';
import { toCsv } from './csv';
import { TextPdf } from './pdfdoc';
import { centsToEur, fmtDay, fullName, isoDay, parseDay } from './utils';

export interface ExpenseFilter {
  status?: string;
  projectId?: string;
  personId?: string;
  from?: string; // AAAA-MM-JJ
  to?: string;
}

export const STATUS_KEYS = ['BROUILLON', 'SOUMISE', 'VALIDEE', 'REFUSEE', 'REMBOURSEE'] as const;

/** Transitions autorisées pour l'équipe administrative. */
export const STAFF_TRANSITIONS: Record<string, string[]> = {
  SOUMISE: ['VALIDEE', 'REFUSEE'],
  VALIDEE: ['REMBOURSEE', 'SOUMISE'],
  REFUSEE: ['SOUMISE'],
  REMBOURSEE: ['VALIDEE'],
};

export function expenseWhere(ensembleId: string, f: ExpenseFilter): Prisma.ExpenseWhereInput {
  const from = parseDay(f.from);
  const to = parseDay(f.to);
  return {
    ensembleId,
    // un brouillon n'a pas encore été remis à l'équipe : il n'apparaît que si on le demande explicitement
    status: f.status && (STATUS_KEYS as readonly string[]).includes(f.status) ? f.status : { not: 'BROUILLON' },
    ...(f.projectId ? { projectId: f.projectId } : {}),
    ...(f.personId ? { personId: f.personId } : {}),
    ...(from || to ? { expenseDate: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
  };
}

export interface ExpenseRow extends Expense {
  ownerName: string;
  projectName: string;
  hasRib: boolean;
}

export async function loadExpenses(ensembleId: string, f: ExpenseFilter, take = 500): Promise<ExpenseRow[]> {
  const rows = await db.expense.findMany({ where: expenseWhere(ensembleId, f), include: { person: true }, orderBy: [{ expenseDate: 'desc' }, { createdAt: 'desc' }], take });
  const archivedIds = rows.filter((r) => r.person.archivedAt).map((r) => r.personId);
  const archived = archivedIds.length ? await db.archivedProfile.findMany({ where: { personId: { in: archivedIds } } }) : [];
  const archivedName = new Map(archived.map((a) => [a.personId, a.displayName]));
  const projectIds = [...new Set(rows.map((r) => r.projectId).filter((x): x is string => !!x))];
  const projects = projectIds.length ? await db.project.findMany({ where: { id: { in: projectIds } }, select: { id: true, name: true } }) : [];
  const projectName = new Map(projects.map((p) => [p.id, p.name]));
  return rows.map(({ person, ...e }) => ({
    ...e,
    ownerName: person.archivedAt ? (archivedName.get(person.id) ?? 'Profil archivé') : fullName(person),
    projectName: e.projectId ? (projectName.get(e.projectId) ?? '') : '',
    hasRib: !!person.ribKey,
  }));
}

export function expensesCsv(rows: ExpenseRow[]): string {
  return toCsv([
    ['Date', 'Nom', 'Projet', 'Catégorie', 'Description', 'Montant (€)', 'Statut', 'Justificatif', 'Décidée le', 'Remboursée le', 'Motif de refus'],
    ...rows.map((r) => [
      isoDay(r.expenseDate),
      r.ownerName,
      r.projectName,
      expenseCategoryLabel(r.category),
      r.description,
      (r.amountCents / 100).toFixed(2).replace('.', ','),
      expenseStatusLabel(r.status),
      r.receiptKey ? 'oui' : 'non',
      r.decidedAt ? isoDay(r.decidedAt) : '',
      r.reimbursedAt ? isoDay(r.reimbursedAt) : '',
      r.refusalReason ?? '',
    ]),
  ]);
}

export async function expensesPdf(rows: ExpenseRow[], title: string): Promise<Uint8Array> {
  const pdf = await TextPdf.create({ landscape: true, footer: `Notes de frais — ${title}` });
  pdf.title('Notes de frais', title);
  const cols = [1.6, 3, 2.2, 1.8, 4, 1.6, 1.6];
  pdf.row(['Date', 'Nom', 'Projet', 'Catégorie', 'Description', 'Montant', 'Statut'], cols, { bold: true });
  let total = 0;
  for (const r of rows) {
    total += r.amountCents;
    pdf.row([fmtDay(r.expenseDate), r.ownerName, r.projectName, expenseCategoryLabel(r.category), r.description, centsToEur(r.amountCents), expenseStatusLabel(r.status)], cols);
  }
  pdf.h2(`Total : ${centsToEur(total)} (${rows.length} note${rows.length > 1 ? 's' : ''})`);
  return pdf.bytes();
}

// ---------- Accès au justificatif : URL signée pour la personne concernée (une heure) ----------

export function signedReceiptUrl(expenseId: string, personId: string): string {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `/api/receipt/${expenseId}?p=${personId}&e=${exp}&s=${sign(`receipt:${expenseId}:${personId}:${exp}`)}`;
}

export function verifyReceiptSignature(expenseId: string, personId: string, exp: string, sig: string): boolean {
  const e = Number(exp);
  if (!Number.isFinite(e) || e < Math.floor(Date.now() / 1000)) return false;
  return verifySignature(`receipt:${expenseId}:${personId}:${e}`, sig);
}

/** Type d'un justificatif ou d'un RIB d'après ses premiers octets : PDF ou image. */
export function sniffDocument(buf: Buffer): { mime: string; ext: string } | null {
  if (buf.length < 12) return null;
  if (buf.subarray(0, 5).toString('ascii') === '%PDF-') return { mime: 'application/pdf', ext: 'pdf' };
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: 'image/png', ext: 'png' };
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return { mime: 'image/webp', ext: 'webp' };
  return null;
}
