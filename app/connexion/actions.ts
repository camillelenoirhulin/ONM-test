'use server';

import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { db } from '@/lib/db';
import { endSession, loginAllowed, loginFailed, loginSucceeded, startSession } from '@/lib/auth';
import { verifyPassword } from '@/lib/crypto';
import { audit } from '@/lib/audit';
import { flash, str } from '@/lib/utils';

export async function loginAction(fd: FormData) {
  const email = str(fd, 'email').toLowerCase();
  const password = String(fd.get('password') ?? '');
  const h = await headers();
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local';
  const key = `${ip}|${email}`;
  if (!loginAllowed(key)) redirect(flash('/connexion', 'err', 'Trop de tentatives. Réessaie dans quelques minutes.'));

  const p = email ? await db.person.findUnique({ where: { loginEmail: email } }) : null;
  const ok = verifyPassword(password, p?.passwordHash) && !!p && !p.archivedAt && (p.isAdmin || p.isStaff);
  if (!ok || !p) {
    loginFailed(key);
    await audit({ action: 'login.failed', actorLabel: email || '(vide)' });
    redirect(flash('/connexion', 'err', 'Adresse e-mail ou mot de passe incorrect.'));
  }
  loginSucceeded(key);
  await startSession(p.id);
  await audit({ ensembleId: p.ensembleId, actorId: p.id, action: 'login' });
  redirect('/staff');
}

export async function logoutAction() {
  await endSession();
  redirect('/connexion');
}
