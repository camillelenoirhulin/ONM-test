'use server';
// Actions de discussion partagées entre l'espace staff (session) et l'espace musicien·ne (lien personnel ou /espace).
import { redirect } from 'next/navigation';
import type { Person } from '@prisma/client';
import { db } from '@/lib/db';
import { requireStaff } from '@/lib/auth';
import { memberCtxFromForm } from '@/lib/member';
import { actorOf, can } from '@/lib/permissions';
import { audit } from '@/lib/audit';
import { canAccessChannel, postMessage, REACTIONS } from '@/lib/chat';
import { deleteFile } from '@/lib/storage';
import { flash, str } from '@/lib/utils';

interface Who {
  person: Person;
  staffView: boolean;
  page: string; // page de discussion à laquelle revenir
}

async function who(fd: FormData): Promise<Who> {
  if (str(fd, 'mode') === 'staff') {
    const me = await requireStaff('chat.use');
    return { person: me, staffView: true, page: '/staff/chat' };
  }
  const ctx = await memberCtxFromForm(fd);
  return { person: ctx.person, staffView: false, page: `${ctx.base}/chat` };
}

async function channelOf(w: Who, id: string) {
  const channel = await db.channel.findUnique({ where: { id } });
  if (!channel || !(await canAccessChannel(w.person, channel, w.staffView))) redirect(flash(w.page, 'err', 'Canal introuvable.'));
  return channel;
}

export async function sendMessage(fd: FormData) {
  const w = await who(fd);
  const channel = await channelOf(w, str(fd, 'channelId'));
  const back = `${w.page}?c=${channel.id}`;
  const img = fd.get('image');
  const res = await postMessage(w.person, channel, String(fd.get('body') ?? ''), img instanceof File ? img : null);
  if (!res.ok) redirect(flash(back, 'err', res.error));
  redirect(back);
}

export async function reactToMessage(fd: FormData) {
  const w = await who(fd);
  const msg = await db.message.findUnique({ where: { id: str(fd, 'messageId') } });
  if (!msg) redirect(w.page);
  const channel = await channelOf(w, msg.channelId);
  const emoji = str(fd, 'emoji');
  if ((REACTIONS as readonly string[]).includes(emoji)) {
    const key = { messageId_personId_emoji: { messageId: msg.id, personId: w.person.id, emoji } };
    const ex = await db.reaction.findUnique({ where: key });
    if (ex) await db.reaction.delete({ where: { id: ex.id } });
    else await db.reaction.create({ data: { messageId: msg.id, personId: w.person.id, emoji } });
  }
  redirect(`${w.page}?c=${channel.id}`);
}

/** Suppression : l'auteur·e, ou l'équipe d'animation (annonces) pour la modération. */
export async function deleteMessage(fd: FormData) {
  const w = await who(fd);
  const msg = await db.message.findUnique({ where: { id: str(fd, 'messageId') } });
  if (!msg) redirect(w.page);
  const channel = await channelOf(w, msg.channelId);
  const moderator = w.staffView && can(actorOf(w.person), 'announcements.write');
  if (msg.authorId !== w.person.id && !moderator) redirect(flash(`${w.page}?c=${channel.id}`, 'err', 'Tu ne peux supprimer que tes propres messages.'));
  await deleteFile(msg.imageKey);
  await db.message.delete({ where: { id: msg.id } });
  if (msg.authorId !== w.person.id) await audit({ ensembleId: w.person.ensembleId, actorId: w.person.id, action: 'chat.moderate', entity: 'message', entityId: msg.id });
  redirect(`${w.page}?c=${channel.id}`);
}
