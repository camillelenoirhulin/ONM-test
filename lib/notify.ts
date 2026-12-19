// Notifications dans l'application + e-mail. (Le web push est une extension prévue : voir README.)
import { db } from './db';
import { personalLink } from './links';
import { appUrl } from './env';
import { sendMail } from './mail';
import { usualFirst } from './utils';

export interface NotifyInput {
  ensembleId: string;
  kind: string;
  title: string;
  body?: string;
  /** Chemin relatif à l'espace musicien·ne (« /dates/abc »), ou absolu s'il commence par /staff. */
  href?: string;
  /** Envoyer aussi un e-mail aux personnes qui ont une adresse. */
  email?: boolean;
}

export async function notify(personIds: string[], n: NotifyInput): Promise<number> {
  const ids = [...new Set(personIds)];
  if (!ids.length) return 0;
  const people = await db.person.findMany({ where: { id: { in: ids }, archivedAt: null, ensembleId: n.ensembleId } });
  if (!people.length) return 0;
  await db.notification.createMany({
    data: people.map((p) => ({ ensembleId: n.ensembleId, personId: p.id, kind: n.kind, title: n.title, body: n.body, href: n.href })),
  });
  if (n.email) {
    for (const p of people) {
      if (!p.email) continue;
      let link: string | null = null;
      if (n.href?.startsWith('/staff')) link = `${appUrl()}${n.href}`;
      else link = personalLink(p, n.href ?? '') ?? personalLink(p);
      await sendMail({
        ensembleId: n.ensembleId,
        to: p.email,
        subject: n.title,
        text: `Bonjour ${usualFirst(p)},\n\n${n.title}\n${n.body ? `\n${n.body}\n` : ''}${link ? `\nOuvrir : ${link}\n` : ''}`,
      });
    }
  }
  return people.length;
}

/** Résout le lien d'une notification pour l'affichage. */
export function resolveHref(base: string, href: string | null | undefined): string {
  if (!href) return base || '/';
  if (href.startsWith('/staff') || href.startsWith('/espace') || href.startsWith('/m/')) return href;
  return `${base}${href}`;
}

/** Personnes (non archivées) qui détiennent un rôle staff donné — pour les alertes internes. */
export async function staffWithRole(ensembleId: string, role: string): Promise<string[]> {
  const staff = await db.person.findMany({ where: { ensembleId, archivedAt: null, OR: [{ isAdmin: true }, { isStaff: true }] } });
  return staff.filter((p) => p.isAdmin || p.staffRoles.split(',').includes(role)).map((p) => p.id);
}
