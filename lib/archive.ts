// F-MEM-08 / F-MEM-09 — Archivage du profil à la demande de la personne.
//  - accusé de réception immédiat, archivage sous 30 jours maximum, confirmation par e-mail ;
//  - le profil disparaît de l'annuaire, le lien est invalidé, les accès sont révoqués ;
//  - seules les données soumises à obligation de conservation (notes de frais, justificatifs, RIB) subsistent,
//    pour la durée légale paramétrée (à valider par un juriste ou un DPO), puis sont purgées ;
//  - les autres données personnelles sont effacées, les statistiques passées pointent vers un profil anonyme.
import type { ArchiveRequest } from '@prisma/client';
import { db } from './db';
import { deleteFile } from './storage';
import { sendMail } from './mail';
import { audit } from './audit';
import { fullName, today, usualFirst } from './utils';
import { randomToken } from './crypto';

export async function requestArchive(ensembleId: string, personId: string, requestedById: string | null): Promise<ArchiveRequest> {
  const existing = await db.archiveRequest.findFirst({ where: { personId, status: 'PENDING' } });
  if (existing) return existing;
  const [ens, person] = await Promise.all([db.ensemble.findUnique({ where: { id: ensembleId } }), db.person.findUniqueOrThrow({ where: { id: personId } })]);
  const days = ens?.archiveDelayDays ?? 30;
  const req = await db.archiveRequest.create({
    data: { ensembleId, personId, requestedById, dueAt: new Date(Date.now() + days * 86400000) },
  });
  if (person.email) {
    await sendMail({
      ensembleId,
      to: person.email,
      subject: "Ta demande d'archivage est bien reçue",
      text:
        `Bonjour ${usualFirst(person)},\n\nNous avons bien reçu ta demande de départ. Ton profil sera archivé dans un délai maximal de ${days} jours ` +
        `et tu recevras un e-mail de confirmation.\n\nÀ l'archivage, ton lien personnel sera désactivé et tes données personnelles effacées, ` +
        `à l'exception des notes de frais, justificatifs et RIB que nous devons conserver pendant la durée légale.\n`,
    });
  }
  await audit({ ensembleId, actorId: requestedById, action: 'archive.request', entity: 'person', entityId: personId });
  return req;
}

export async function processArchive(requestId: string, actorId: string | null): Promise<void> {
  const req = await db.archiveRequest.findUniqueOrThrow({ where: { id: requestId }, include: { person: true } });
  if (req.status === 'DONE') return;
  const person = req.person;
  if (person.isAdmin) {
    const admins = await db.person.count({ where: { ensembleId: person.ensembleId, isAdmin: true, archivedAt: null } });
    if (admins <= 1) throw new Error("Impossible d'archiver le dernier administrateur.");
  }
  const ens = await db.ensemble.findUnique({ where: { id: person.ensembleId } });
  const expenses = await db.expense.findMany({ where: { personId: person.id } });
  const retained = expenses.length > 0 || !!person.ribKey;
  const last = expenses.reduce((m, e) => (e.expenseDate > m ? e.expenseDate : m), new Date());
  const retainUntil = retained ? new Date(last.getTime() + (ens?.expenseRetentionYears ?? 10) * 365.25 * 86400000) : null;
  const name = fullName(person);
  const email = person.email;

  const messages = await db.message.findMany({ where: { authorId: person.id, imageKey: { not: null } }, select: { imageKey: true } });
  const t = today();

  await db.$transaction(async (tx) => {
    if (retained) {
      await tx.archivedProfile.upsert({
        where: { personId: person.id },
        create: { ensembleId: person.ensembleId, personId: person.id, displayName: name, retainUntil },
        update: { displayName: name, retainUntil, purgedAt: null },
      });
    }
    await tx.session.deleteMany({ where: { personId: person.id } });
    await tx.notification.deleteMany({ where: { personId: person.id } });
    await tx.partAssignment.deleteMany({ where: { personId: person.id } });
    await tx.invitation.deleteMany({ where: { inviterId: person.id } });
    await tx.announcementRead.deleteMany({ where: { personId: person.id } });
    await tx.reaction.deleteMany({ where: { personId: person.id } });
    await tx.membership.deleteMany({ where: { personId: person.id } });
    await tx.projectAccess.deleteMany({ where: { personId: person.id } });
    await tx.inviteQuotaOverride.deleteMany({ where: { personId: person.id } });
    // dates à venir : la personne n'est plus sollicitée ni affectée ; dates passées : conservées, anonymisées
    await tx.availability.deleteMany({ where: { personId: person.id, date: { date: { gte: t } } } });
    await tx.assignment.deleteMany({ where: { personId: person.id, date: { date: { gte: t } } } });
    await tx.availability.updateMany({ where: { personId: person.id }, data: { note: null } });
    await tx.assignment.updateMany({ where: { personId: person.id }, data: { absenceNote: null } });
    await tx.message.updateMany({ where: { authorId: person.id }, data: { body: '[message supprimé]', imageKey: null } });
    await tx.person.update({
      where: { id: person.id },
      data: {
        firstName: 'Profil',
        lastName: 'archivé',
        usualName: null,
        anonLabel: `Archivé·e #${randomToken(3).slice(0, 4).toUpperCase()}`,
        email: null,
        phone: null,
        address: null,
        instruments: '',
        mainInstrument: null,
        loginEmail: null,
        passwordHash: null,
        isAdmin: false,
        isStaff: false,
        staffRoles: '',
        linkTokenHash: null,
        linkTokenEnc: null,
        linkEnabled: false,
        linkExpiresAt: null,
        imageRightsAt: null,
        gdprConsentAt: null,
        dietary: null,
        practicalInfo: null,
        background: null,
        archivedAt: new Date(),
        // ribKey / ribName conservés uniquement si une obligation de conservation s'applique (purgés avec l'archive)
        ...(retained ? {} : { ribKey: null, ribName: null, ribUploadedAt: null }),
      },
    });
    await tx.archiveRequest.update({ where: { id: requestId }, data: { status: 'DONE', processedAt: new Date() } });
  });

  for (const m of messages) await deleteFile(m.imageKey);

  if (email) {
    await sendMail({
      ensembleId: person.ensembleId,
      to: email,
      subject: 'Ton profil a été archivé',
      text: `Bonjour,\n\nTon profil vient d'être archivé : ton lien personnel est désactivé et tes données personnelles ont été effacées${retained ? ", à l'exception des notes de frais, justificatifs et RIB conservés pour la durée légale" : ''}.\n\nMerci pour ta participation !\n`,
    });
  }
  await audit({ ensembleId: person.ensembleId, actorId, action: 'archive.done', entity: 'person', entityId: person.id, meta: { retained } });
}

/** Purge les données conservées pour obligation légale une fois la durée écoulée. */
export async function purgeExpiredRetention(): Promise<number> {
  const due = await db.archivedProfile.findMany({ where: { purgedAt: null, retainUntil: { lt: new Date() } } });
  for (const prof of due) {
    const person = await db.person.findUnique({ where: { id: prof.personId } });
    const expenses = await db.expense.findMany({ where: { personId: prof.personId } });
    for (const e of expenses) await deleteFile(e.receiptKey);
    await deleteFile(person?.ribKey);
    await db.expense.deleteMany({ where: { personId: prof.personId } });
    await db.person.update({ where: { id: prof.personId }, data: { ribKey: null, ribName: null, ribUploadedAt: null } });
    await db.archivedProfile.update({ where: { id: prof.id }, data: { purgedAt: new Date(), displayName: '[purgé]' } });
    await audit({ ensembleId: prof.ensembleId, action: 'archive.purge', entity: 'person', entityId: prof.personId });
  }
  return due.length;
}
