// Authentification du staff et de l'administrateur : e-mail + mot de passe, session en base (révocable).
// Les musicien·ne·s n'ont pas de compte : voir src/lib/member.ts (lien personnel).
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { Person } from '@prisma/client';
import { db } from './db';
import { randomToken, sha256 } from './crypto';
import { actorOf, can, type Actor, type Capability } from './permissions';

const COOKIE = 'orch_sid';
const SESSION_DAYS = 14;

export async function startSession(personId: string): Promise<void> {
  const token = randomToken();
  await db.session.create({
    data: { tokenHash: sha256(token), personId, expiresAt: new Date(Date.now() + SESSION_DAYS * 86400000) },
  });
  const c = await cookies();
  c.set(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_DAYS * 86400,
  });
}

export async function endSession(): Promise<void> {
  const c = await cookies();
  const token = c.get(COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: sha256(token) } });
  c.delete(COOKIE);
}

/** Personne connectée (admin / staff), ou null. Mémorisé pour la durée d'un rendu. */
export const currentPerson = cache(async (): Promise<Person | null> => {
  const c = await cookies();
  const token = c.get(COOKIE)?.value;
  if (!token) return null;
  const s = await db.session.findUnique({ where: { tokenHash: sha256(token) }, include: { person: true } });
  if (!s || s.expiresAt < new Date()) return null;
  const p = s.person;
  if (p.archivedAt || !(p.isAdmin || p.isStaff)) return null;
  return p;
});

export function actor(p: Person): Actor {
  return actorOf(p);
}

/** Exige une personne connectée avec accès à l'espace staff, et éventuellement une capacité. */
export async function requireStaff(cap?: Capability): Promise<Person> {
  const me = await currentPerson();
  if (!me) redirect('/connexion');
  if (cap && !can(actorOf(me), cap)) redirect('/staff/interdit');
  return me;
}

// ---------- Limitation des tentatives de connexion (en mémoire ; à remplacer par Redis en multi-instances) ----------
const attempts = new Map<string, { n: number; first: number }>();
const WINDOW = 15 * 60 * 1000;
const MAX = 6;

export function loginAllowed(key: string): boolean {
  const a = attempts.get(key);
  if (!a || Date.now() - a.first > WINDOW) return true;
  return a.n < MAX;
}
export function loginFailed(key: string): void {
  const a = attempts.get(key);
  if (!a || Date.now() - a.first > WINDOW) attempts.set(key, { n: 1, first: Date.now() });
  else a.n++;
}
export function loginSucceeded(key: string): void {
  attempts.delete(key);
}
