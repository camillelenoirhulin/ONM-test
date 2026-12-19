// Image d'un message : URL signée d'une heure ou session staff, accès au canal revérifié.
import { db } from '@/lib/db';
import { currentPerson } from '@/lib/auth';
import { canAccessChannel, sniffImage, verifyChatImageSignature } from '@/lib/chat';
import { getFile } from '@/lib/storage';
import { binary, forbidden, notFound, unauthorized } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const url = new URL(req.url);
  const msg = await db.message.findUnique({ where: { id }, include: { channel: true } });
  if (!msg?.imageKey) return notFound();

  const p = url.searchParams.get('p');
  const e = url.searchParams.get('e');
  const s = url.searchParams.get('s');
  if (p && e && s) {
    if (!verifyChatImageSignature(id, p, e, s)) return forbidden();
    const person = await db.person.findUnique({ where: { id: p } });
    if (!person || person.archivedAt) return forbidden();
    // le canal est revérifié : staff (tous les canaux) ou musicien·ne (ses canaux)
    const staffView = person.isStaff || person.isAdmin;
    if (!(await canAccessChannel(person, msg.channel, staffView))) return forbidden();
  } else {
    const me = await currentPerson();
    if (!me) return unauthorized();
    if (!(await canAccessChannel(me, msg.channel, true))) return forbidden();
  }
  const data = await getFile(msg.imageKey);
  const mime = sniffImage(data);
  if (!mime) return notFound();
  return binary(data, { type: mime });
}
