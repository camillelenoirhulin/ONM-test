// Lien personnel des musicien·ne·s (F-MEM-02, F-MEM-10). Aucune dépendance à Next : utilisable
// aussi par les scripts (tâche planifiée). Le jeton n'est jamais stocké en clair :
//  - linkTokenHash (SHA-256) sert à retrouver la personne depuis l'URL ;
//  - linkTokenEnc (AES-GCM) permet au staff de renvoyer le même lien par e-mail.
import { db } from './db';
import { decryptText, encryptText, randomToken, sha256 } from './crypto';
import { appUrl } from './env';
import { audit } from './audit';
import { sendMail } from './mail';
import { usualFirst } from './utils';

async function validityDate(ensembleId: string): Promise<Date | null> {
  const ens = await db.ensemble.findUnique({ where: { id: ensembleId } });
  const days = ens?.linkValidityDays ?? 0;
  return days > 0 ? new Date(Date.now() + days * 86400000) : null;
}

/** Crée un nouveau jeton : l'ancien lien cesse aussitôt de fonctionner. */
export async function issueLink(personId: string): Promise<string> {
  const p = await db.person.findUniqueOrThrow({ where: { id: personId } });
  const token = randomToken(32);
  await db.person.update({
    where: { id: personId },
    data: {
      linkTokenHash: sha256(token),
      linkTokenEnc: encryptText(token, 'link'),
      linkEnabled: true,
      linkExpiresAt: await validityDate(p.ensembleId),
    },
  });
  return token;
}

export function personalLink(p: { linkTokenEnc: string | null }, path = ''): string | null {
  if (!p.linkTokenEnc) return null;
  try {
    return `${appUrl()}/m/${decryptText(p.linkTokenEnc, 'link')}${path}`;
  } catch {
    return null;
  }
}

/** Envoie (ou renvoie) le lien personnel par e-mail et trace la date d'envoi. */
export async function sendPersonalLink(personId: string, actorId: string | null): Promise<{ ok: boolean; reason?: string }> {
  const p = await db.person.findUniqueOrThrow({ where: { id: personId } });
  if (p.archivedAt) return { ok: false, reason: 'Profil archivé.' };
  if (!p.email) return { ok: false, reason: "Ce profil n'a pas d'adresse e-mail." };
  if (!p.linkTokenEnc) await issueLink(personId);
  const fresh = await db.person.findUniqueOrThrow({ where: { id: personId } });
  const link = personalLink(fresh);
  if (!link) return { ok: false, reason: 'Lien indisponible : régénère-le.' };
  await sendMail({
    ensembleId: p.ensembleId,
    to: p.email,
    subject: 'Ton espace musicien·ne',
    text:
      `Bonjour ${usualFirst(p)},\n\n` +
      `Voici ton lien personnel pour accéder à ton espace (disponibilités, dates, partitions, notes de frais) :\n\n${link}\n\n` +
      `Ce lien est strictement personnel : ne le transfère à personne. Tu peux l'ouvrir depuis n'importe quel appareil, ` +
      `sans mot de passe, et l'ajouter à l'écran d'accueil de ton téléphone.\n` +
      `Si tu le perds ou si tu penses qu'il a été partagé, demande-en un nouveau au staff.\n`,
  });
  await db.person.update({ where: { id: personId }, data: { linkLastSentAt: new Date() } });
  await audit({ ensembleId: p.ensembleId, actorId, action: 'link.send', entity: 'person', entityId: personId });
  return { ok: true };
}
