'use server';
// Actions de l'espace musicien·ne. Chaque action revérifie l'identité : jeton du lien personnel (champ caché « token »)
// ou, pour un·e staff-musicien·ne sous /espace, la session. Aucune confiance dans l'identifiant d'une personne reçu du navigateur.
import { redirect } from 'next/navigation';
import type { Expense } from '@prisma/client';
import { db } from '@/lib/db';
import { memberCtxFromForm } from '@/lib/member';
import { audit } from '@/lib/audit';
import { notify, staffWithRole } from '@/lib/notify';
import { requestArchive } from '@/lib/archive';
import { inviteQuota } from '@/lib/member-data';
import { sniffDocument } from '@/lib/expenses';
import { deleteFile, putFile } from '@/lib/storage';
import { EXPENSE_CATEGORIES, dateTypeLabel } from '@/lib/catalog';
import { bool, eurToCents, flash, fmtShort, fullName, optStr, parseDay, str } from '@/lib/utils';

const ANSWERS = ['DISPONIBLE', 'INDISPONIBLE', 'A_CONFIRMER'];
const DOC_MAX = 8 * 1024 * 1024;

/** Chemin de retour à l'intérieur de l'espace de la personne (jamais fourni tel quel par le navigateur). */
function inside(base: string, fd: FormData, fallback: string): string {
  const raw = str(fd, 'next');
  // on n'accepte qu'un chemin relatif de l'espace, composé de caractères sûrs
  if (/^\/[a-z0-9/_-]*$/i.test(raw) && !raw.includes('//')) return `${base}${raw}`;
  return `${base}${fallback}`;
}

// ---------------------------------------------------------------- disponibilités (F-DIS)

export async function answerAvailability(fd: FormData) {
  const ctx = await memberCtxFromForm(fd);
  const back = inside(ctx.base, fd, '/dates');
  const answer = str(fd, 'answer');
  if (!ANSWERS.includes(answer)) redirect(flash(back, 'err', 'Réponse inconnue.'));
  const av = await db.availability.findFirst({ where: { dateId: str(fd, 'dateId'), personId: ctx.person.id }, include: { date: { include: { project: true } } } });
  if (!av || av.date.status === 'ANNULEE') redirect(flash(back, 'err', 'Cette demande n’existe plus.'));
  const assigned = await db.assignment.findUnique({ where: { dateId_personId: { dateId: av.dateId, personId: ctx.person.id } } });
  if (assigned) redirect(flash(back, 'err', 'Tu es déjà affecté·e à cette date : pour un empêchement, utilise « Prévenir d’une absence ».'));
  await db.availability.update({ where: { id: av.id }, data: { answer, answeredAt: new Date(), note: optStr(fd, 'note')?.slice(0, 500) ?? av.note } });
  redirect(flash(back, 'ok', answer === 'DISPONIBLE' ? 'Merci, c’est noté : tu es disponible.' : answer === 'INDISPONIBLE' ? 'Merci, c’est noté : tu es indisponible.' : 'Merci, c’est noté : à confirmer.'));
}

/** F-DIS-09 : absence ou retard déclaré par la personne affectée ; le staff est prévenu. */
export async function declareAbsence(fd: FormData) {
  const ctx = await memberCtxFromForm(fd);
  const dateId = str(fd, 'dateId');
  const back = `${ctx.base}/dates/${dateId}`;
  const kind = str(fd, 'kind');
  if (!['ABSENT', 'RETARD', 'NONE'].includes(kind)) redirect(flash(back, 'err', 'Choix inconnu.'));
  const a = await db.assignment.findUnique({ where: { dateId_personId: { dateId, personId: ctx.person.id } }, include: { date: { include: { project: true } } } });
  if (!a) redirect(flash(back, 'err', 'Tu n’es pas affecté·e à cette date.'));
  const note = optStr(fd, 'note')?.slice(0, 300) ?? null;
  await db.assignment.update({
    where: { id: a.id },
    data: kind === 'NONE' ? { absence: null, absenceNote: null, absenceAt: null } : { absence: kind, absenceNote: note, absenceAt: new Date() },
  });
  if (kind !== 'NONE') {
    const staff = [...new Set([...(await staffWithRole(ctx.person.ensembleId, 'PRODUCTION')), ...(await staffWithRole(ctx.person.ensembleId, 'RECRUTEMENT'))])];
    await notify(staff, {
      ensembleId: ctx.person.ensembleId,
      kind: 'ABSENCE',
      title: `${kind === 'ABSENT' ? 'Absence' : 'Retard'} : ${fullName(ctx.person)} — ${a.date.project.name}, ${dateTypeLabel(a.date.type)} du ${fmtShort(a.date.date)}`,
      body: note ?? undefined,
      href: `/staff/projets/${a.date.projectId}/dates/${a.dateId}`,
      email: true,
    });
  }
  redirect(flash(back, 'ok', kind === 'NONE' ? 'Déclaration retirée.' : 'L’équipe est prévenue. Merci !'));
}

// ---------------------------------------------------------------- invitations (F-INV)

export async function addInvitation(fd: FormData) {
  const ctx = await memberCtxFromForm(fd);
  const dateId = str(fd, 'dateId');
  const back = `${ctx.base}/dates/${dateId}`;
  const guest = str(fd, 'guestName').slice(0, 120);
  if (guest.length < 2) redirect(flash(back, 'err', 'Indique le nom de la personne invitée.'));
  const a = await db.assignment.findUnique({ where: { dateId_personId: { dateId, personId: ctx.person.id } }, include: { date: { include: { project: true } } } });
  if (!a || a.date.status === 'ANNULEE') redirect(flash(back, 'err', 'Les invitations sont réservées aux personnes affectées à la date.'));
  const [override, used] = await Promise.all([
    db.inviteQuotaOverride.findUnique({ where: { dateId_personId: { dateId, personId: ctx.person.id } } }),
    db.invitation.count({ where: { dateId, inviterId: ctx.person.id } }),
  ]);
  const quota = inviteQuota({ override: override?.quota, date: a.date, project: a.date.project });
  if (used >= quota) redirect(flash(back, 'err', `Tu as utilisé tes ${quota} invitation${quota > 1 ? 's' : ''} pour cette date.`));
  await db.invitation.create({ data: { ensembleId: ctx.person.ensembleId, dateId, inviterId: ctx.person.id, guestName: guest } });
  redirect(flash(back, 'ok', `${guest} est sur ta liste d’invité·e·s.`));
}

export async function removeInvitation(fd: FormData) {
  const ctx = await memberCtxFromForm(fd);
  const inv = await db.invitation.findFirst({ where: { id: str(fd, 'invitationId'), inviterId: ctx.person.id } });
  if (inv) await db.invitation.delete({ where: { id: inv.id } });
  redirect(flash(inv ? `${ctx.base}/dates/${inv.dateId}` : `${ctx.base}/dates`, 'ok', 'Invitation retirée.'));
}

// ---------------------------------------------------------------- partitions : code d'accès (F-PAR-09)

export async function unlockProject(fd: FormData) {
  const ctx = await memberCtxFromForm(fd);
  const back = `${ctx.base}/partitions`;
  const project = await db.project.findFirst({ where: { id: str(fd, 'projectId'), ensembleId: ctx.person.ensembleId } });
  if (!project || !project.accessCode) redirect(back);
  if (str(fd, 'code').toLowerCase() !== project.accessCode.trim().toLowerCase()) {
    await audit({ ensembleId: ctx.person.ensembleId, actorId: ctx.person.id, action: 'scores.code_failed', entity: 'project', entityId: project.id });
    redirect(flash(back, 'err', 'Code incorrect.'));
  }
  await db.projectAccess.upsert({
    where: { projectId_personId: { projectId: project.id, personId: ctx.person.id } },
    create: { projectId: project.id, personId: ctx.person.id },
    update: {},
  });
  redirect(flash(back, 'ok', 'Matériel déverrouillé.'));
}

// ---------------------------------------------------------------- profil, RIB, archivage (F-MEM)

export async function updateProfile(fd: FormData) {
  const ctx = await memberCtxFromForm(fd);
  const back = `${ctx.base}/infos`;
  const email = str(fd, 'email').slice(0, 160);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) redirect(flash(back, 'err', 'Adresse e-mail invalide.'));
  const p = ctx.person;
  await db.person.update({
    where: { id: p.id },
    data: {
      email: email || null,
      phone: optStr(fd, 'phone')?.slice(0, 40) ?? null,
      address: optStr(fd, 'address')?.slice(0, 300) ?? null,
      dietary: optStr(fd, 'dietary')?.slice(0, 300) ?? null,
      practicalInfo: optStr(fd, 'practicalInfo')?.slice(0, 1000) ?? null,
      background: optStr(fd, 'background')?.slice(0, 2000) ?? null,
      // les consentements ne s'enregistrent qu'en cochant, et gardent leur date d'origine
      imageRightsAt: bool(fd, 'imageRights') ? (p.imageRightsAt ?? new Date()) : null,
      gdprConsentAt: bool(fd, 'gdpr') ? (p.gdprConsentAt ?? new Date()) : p.gdprConsentAt,
    },
  });
  redirect(flash(back, 'ok', 'Tes informations sont enregistrées.'));
}

export async function uploadRib(fd: FormData) {
  const ctx = await memberCtxFromForm(fd);
  const back = `${ctx.base}/infos`;
  const f = fd.get('rib');
  if (!(f instanceof File) || !f.size) redirect(flash(back, 'err', 'Choisis ton RIB (PDF ou photo).'));
  if (f.size > DOC_MAX) redirect(flash(back, 'err', 'Fichier trop lourd (8 Mo maximum).'));
  const buf = Buffer.from(await f.arrayBuffer());
  const kind = sniffDocument(buf);
  if (!kind) redirect(flash(back, 'err', 'Format non reconnu : envoie un PDF, un JPEG, un PNG ou un WebP.'));
  const key = await putFile('ribs', buf);
  const old = ctx.person.ribKey;
  await db.person.update({ where: { id: ctx.person.id }, data: { ribKey: key, ribName: `RIB.${kind.ext}`, ribUploadedAt: new Date() } });
  await deleteFile(old);
  await audit({ ensembleId: ctx.person.ensembleId, actorId: ctx.person.id, action: 'rib.upload', entity: 'person', entityId: ctx.person.id });
  redirect(flash(back, 'ok', 'RIB enregistré (chiffré, visible de l’équipe administrative uniquement).'));
}

export async function deleteRib(fd: FormData) {
  const ctx = await memberCtxFromForm(fd);
  await deleteFile(ctx.person.ribKey);
  await db.person.update({ where: { id: ctx.person.id }, data: { ribKey: null, ribName: null, ribUploadedAt: null } });
  await audit({ ensembleId: ctx.person.ensembleId, actorId: ctx.person.id, action: 'rib.delete', entity: 'person', entityId: ctx.person.id });
  redirect(flash(`${ctx.base}/infos`, 'ok', 'RIB supprimé.'));
}

export async function requestMyArchive(fd: FormData) {
  const ctx = await memberCtxFromForm(fd);
  const back = `${ctx.base}/infos`;
  if (!bool(fd, 'confirm')) redirect(flash(back, 'err', 'Coche la case pour confirmer ta demande.'));
  await requestArchive(ctx.person.ensembleId, ctx.person.id, ctx.person.id);
  redirect(flash(back, 'ok', 'Demande reçue : ton profil sera archivé dans le délai annoncé.'));
}

// ---------------------------------------------------------------- notes de frais (F-FRA)

export async function saveExpense(fd: FormData) {
  const ctx = await memberCtxFromForm(fd);
  const back = `${ctx.base}/frais`;
  const id = str(fd, 'expenseId');
  const amountCents = eurToCents(str(fd, 'amount'));
  const expenseDate = parseDay(str(fd, 'expenseDate'));
  const category = str(fd, 'category');
  const description = str(fd, 'description').slice(0, 300);
  if (!amountCents) redirect(flash(back, 'err', 'Montant invalide (exemple : 24,50).'));
  if (!expenseDate) redirect(flash(back, 'err', 'Date invalide.'));
  if (!EXPENSE_CATEGORIES.some((c) => c.key === category)) redirect(flash(back, 'err', 'Choisis une catégorie.'));
  if (!description) redirect(flash(back, 'err', 'Décris la dépense en quelques mots.'));
  let projectId: string | null = str(fd, 'projectId') || null;
  if (projectId && !(await db.project.findFirst({ where: { id: projectId, ensembleId: ctx.person.ensembleId } }))) projectId = null;

  let existing: Expense | null = null;
  if (id) {
    existing = await db.expense.findFirst({ where: { id, personId: ctx.person.id } });
    if (!existing || !['BROUILLON', 'REFUSEE'].includes(existing.status)) redirect(flash(back, 'err', 'Cette note ne peut plus être modifiée.'));
  }

  let receipt: { key: string; name: string } | null = null;
  const f = fd.get('receipt');
  if (f instanceof File && f.size > 0) {
    if (f.size > DOC_MAX) redirect(flash(back, 'err', 'Justificatif trop lourd (8 Mo maximum).'));
    const buf = Buffer.from(await f.arrayBuffer());
    const kind = sniffDocument(buf);
    if (!kind) redirect(flash(back, 'err', 'Justificatif : PDF, JPEG, PNG ou WebP uniquement.'));
    receipt = { key: await putFile('receipts', buf), name: `justificatif.${kind.ext}` };
  }

  const submit = str(fd, 'op') === 'submit';
  const data = {
    expenseDate,
    projectId,
    category,
    amountCents,
    description,
    status: submit ? 'SOUMISE' : 'BROUILLON',
    submittedAt: submit ? new Date() : null,
    refusalReason: null,
    ...(receipt ? { receiptKey: receipt.key, receiptName: receipt.name } : {}),
  };
  if (existing) {
    await db.expense.update({ where: { id: existing.id }, data });
    if (receipt) await deleteFile(existing.receiptKey);
  } else {
    await db.expense.create({ data: { ...data, ensembleId: ctx.person.ensembleId, personId: ctx.person.id } });
  }
  if (submit) await notifyAdminOfExpense(ctx.person.ensembleId, fullName(ctx.person));
  redirect(flash(back, 'ok', submit ? 'Note de frais envoyée à l’équipe administrative.' : 'Brouillon enregistré.'));
}

async function notifyAdminOfExpense(ensembleId: string, who: string) {
  const admins = await staffWithRole(ensembleId, 'ADMINISTRATIF');
  await notify(admins, { ensembleId, kind: 'EXPENSE', title: `Nouvelle note de frais de ${who}`, href: '/staff/frais?status=SOUMISE' });
}

export async function submitExpense(fd: FormData) {
  const ctx = await memberCtxFromForm(fd);
  const e = await db.expense.findFirst({ where: { id: str(fd, 'expenseId'), personId: ctx.person.id } });
  const back = `${ctx.base}/frais`;
  if (!e || !['BROUILLON', 'REFUSEE'].includes(e.status)) redirect(flash(back, 'err', 'Cette note ne peut pas être envoyée.'));
  await db.expense.update({ where: { id: e.id }, data: { status: 'SOUMISE', submittedAt: new Date(), refusalReason: null } });
  await notifyAdminOfExpense(ctx.person.ensembleId, fullName(ctx.person));
  redirect(flash(back, 'ok', 'Note de frais envoyée.'));
}

export async function deleteExpense(fd: FormData) {
  const ctx = await memberCtxFromForm(fd);
  const back = `${ctx.base}/frais`;
  const e = await db.expense.findFirst({ where: { id: str(fd, 'expenseId'), personId: ctx.person.id } });
  if (!e || !['BROUILLON', 'REFUSEE'].includes(e.status)) redirect(flash(back, 'err', 'Seuls les brouillons et les notes refusées peuvent être supprimés.'));
  await deleteFile(e.receiptKey);
  await db.expense.delete({ where: { id: e.id } });
  redirect(flash(back, 'ok', 'Note supprimée.'));
}

// ---------------------------------------------------------------- annonces, notifications

export async function markNotificationsRead(fd: FormData) {
  const ctx = await memberCtxFromForm(fd);
  await db.notification.updateMany({ where: { personId: ctx.person.id, readAt: null }, data: { readAt: new Date() } });
  redirect(ctx.base);
}
