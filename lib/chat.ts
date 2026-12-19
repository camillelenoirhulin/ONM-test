// Discussion (F-COM) : canal général, un canal par projet, un canal par groupe d'instruments.
// Pas de messages privés. Les images sont chiffrées au repos et servies par URL signée.
import type { Channel, Person } from '@prisma/client';
import { db } from './db';
import { sign, verifySignature } from './crypto';
import { GROUPS, groupOfPerson } from './catalog';
import { putFile } from './storage';

export const REACTIONS = ['👍', '❤️', '😂', '👏', '🎶'] as const;
export const MAX_MESSAGE = 2000;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const IMAGE_URL_TTL = 3600;

async function ensureChannel(ensembleId: string, kind: string, refId: string, name: string): Promise<Channel> {
  return db.channel.upsert({
    where: { ensembleId_kind_refId: { ensembleId, kind, refId } },
    create: { ensembleId, kind, refId, name },
    update: { name },
  });
}

/** Projets (non archivés) auxquels la personne est liée : demande de disponibilité ou affectation. */
async function projectIdsOf(person: Person): Promise<Set<string>> {
  const [av, as] = await Promise.all([
    db.availability.findMany({ where: { personId: person.id }, select: { date: { select: { projectId: true } } } }),
    db.assignment.findMany({ where: { personId: person.id }, select: { date: { select: { projectId: true } } } }),
  ]);
  return new Set([...av, ...as].map((x) => x.date.projectId));
}

/**
 * Canaux accessibles. `staffView` : l'équipe voit tous les projets et tous les groupes (modération) ;
 * un·e musicien·ne ne voit que ses projets et son groupe.
 */
export async function listChannels(person: Person, staffView: boolean): Promise<Channel[]> {
  const out: Channel[] = [await ensureChannel(person.ensembleId, 'GENERAL', 'general', 'Général')];
  const mine = staffView ? null : await projectIdsOf(person);
  const projects = await db.project.findMany({
    where: { ensembleId: person.ensembleId, archivedAt: null, ...(mine ? { id: { in: [...mine] } } : {}) },
    orderBy: { name: 'asc' },
  });
  for (const p of projects) out.push(await ensureChannel(person.ensembleId, 'PROJECT', p.id, p.name));
  const myGroup = groupOfPerson(person);
  for (const g of GROUPS) {
    if (staffView || g.key === myGroup) out.push(await ensureChannel(person.ensembleId, 'GROUP', g.key, `Pupitre · ${g.label}`));
  }
  return out;
}

export async function canAccessChannel(person: Person, channel: Channel, staffView: boolean): Promise<boolean> {
  if (channel.ensembleId !== person.ensembleId) return false;
  if (channel.kind === 'GENERAL') return true;
  if (staffView) return true;
  if (channel.kind === 'GROUP') return groupOfPerson(person) === channel.refId;
  if (channel.kind === 'PROJECT') return (await projectIdsOf(person)).has(channel.refId);
  return false;
}

/** Détection du type d'image par ses premiers octets (on ne se fie pas au type déclaré par le navigateur). */
export function sniffImage(buf: Buffer): 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp' | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.subarray(0, 4).toString('ascii') === 'GIF8') return 'image/gif';
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  return null;
}

export async function postMessage(person: Person, channel: Channel, rawBody: string, image?: File | null): Promise<{ ok: true } | { ok: false; error: string }> {
  const body = rawBody.trim().slice(0, MAX_MESSAGE);
  let imageKey: string | null = null;
  if (image && image.size > 0) {
    if (image.size > MAX_IMAGE_BYTES) return { ok: false, error: 'Image trop lourde (5 Mo maximum).' };
    const buf = Buffer.from(await image.arrayBuffer());
    if (!sniffImage(buf)) return { ok: false, error: 'Format d’image non reconnu (JPEG, PNG, GIF ou WebP).' };
    imageKey = await putFile('chat', buf);
  }
  if (!body && !imageKey) return { ok: false, error: 'Message vide.' };
  await db.message.create({ data: { channelId: channel.id, authorId: person.id, body, imageKey } });
  return { ok: true };
}

export async function recentMessages(channelId: string, take = 80) {
  const rows = await db.message.findMany({
    where: { channelId },
    orderBy: { createdAt: 'desc' },
    take,
    include: { author: true, reactions: true },
  });
  return rows.reverse();
}

export function signedChatImageUrl(messageId: string, personId: string): string {
  const exp = Math.floor(Date.now() / 1000) + IMAGE_URL_TTL;
  return `/api/chat-image/${messageId}?p=${personId}&e=${exp}&s=${sign(`chat:${messageId}:${personId}:${exp}`)}`;
}

export function verifyChatImageSignature(messageId: string, personId: string, exp: string, sig: string): boolean {
  const e = Number(exp);
  if (!Number.isFinite(e) || e < Math.floor(Date.now() / 1000)) return false;
  return verifySignature(`chat:${messageId}:${personId}:${e}`, sig);
}
