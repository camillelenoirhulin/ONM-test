// Espace musicien·ne : accès par lien personnel (jeton long et aléatoire, sans compte ni mot de passe).
// Un·e staff qui est aussi musicien·ne retrouve le même espace depuis sa session, sous /espace.
import { redirect } from 'next/navigation';
import type { Person } from '@prisma/client';
import { db } from './db';
import { currentPerson } from './auth';
import { sha256 } from './crypto';
import { audit } from './audit';

export { issueLink, personalLink, sendPersonalLink } from './links';

export interface MemberCtx {
  person: Person;
  /** Préfixe des URL de l'espace : /m/<jeton> ou /espace. */
  base: string;
  token: string | null;
}

export async function memberFromToken(token: string): Promise<Person | null> {
  if (!token || token.length < 20) return null;
  const p = await db.person.findUnique({ where: { linkTokenHash: sha256(token) } });
  if (!p || p.archivedAt || !p.linkEnabled || !p.isMusician) return null;
  if (p.linkExpiresAt && p.linkExpiresAt < new Date()) return null;
  return p;
}

/**
 * Contexte de l'espace musicien·ne. Avec un jeton : accès par lien. Sans jeton : session staff (/espace).
 * `log` journalise l'accès (F-MEM-10) — à activer dans le layout, pas dans chaque action.
 */
export async function requireMemberCtx(token?: string | null, opts?: { log?: boolean }): Promise<MemberCtx> {
  if (token) {
    const p = await memberFromToken(token);
    if (!p) redirect('/lien-invalide');
    if (opts?.log) {
      // une trace par visite, pas une par rafraîchissement : on n'écrit pas deux fois dans la même demi-heure
      const recent = await db.auditLog.findFirst({ where: { actorId: p.id, action: 'link.access', createdAt: { gt: new Date(Date.now() - 30 * 60_000) } }, select: { id: true } });
      if (!recent) await audit({ ensembleId: p.ensembleId, actorId: p.id, actorLabel: 'lien personnel', action: 'link.access', entity: 'person', entityId: p.id });
    }
    return { person: p, base: `/m/${token}`, token };
  }
  const me = await currentPerson();
  if (!me) redirect('/connexion');
  if (!me.isMusician) redirect('/staff');
  return { person: me, base: '/espace', token: null };
}

/** Retrouve le contexte depuis un formulaire (champ caché « token », sinon session). */
export async function memberCtxFromForm(fd: FormData): Promise<MemberCtx> {
  const t = fd.get('token');
  return requireMemberCtx(typeof t === 'string' && t ? t : null);
}
