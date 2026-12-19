// Consultation d'un RIB (F-FRA-02) : réservée à l'administration et au rôle ADMINISTRATIF, chaque accès est journalisé.
import { db } from '@/lib/db';
import { currentPerson } from '@/lib/auth';
import { actorOf, can } from '@/lib/permissions';
import { getFile } from '@/lib/storage';
import { sniffDocument } from '@/lib/expenses';
import { audit } from '@/lib/audit';
import { binary, forbidden, notFound, unauthorized } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ personId: string }> }) {
  const { personId } = await params;
  const me = await currentPerson();
  if (!me) return unauthorized();
  if (!can(actorOf(me), 'expenses.manage')) return forbidden();
  const person = await db.person.findFirst({ where: { id: personId, ensembleId: me.ensembleId } });
  if (!person?.ribKey) return notFound();
  const data = await getFile(person.ribKey);
  const kind = sniffDocument(data) ?? { mime: 'application/octet-stream', ext: 'bin' };
  await audit({ ensembleId: me.ensembleId, actorId: me.id, action: 'rib.view', entity: 'person', entityId: person.id });
  return binary(data, { type: kind.mime, filename: `RIB-${person.lastName}.${kind.ext}` });
}
