// Justificatif d'une note de frais : l'administration (session) ou la personne concernée (URL signée d'une heure).
import { db } from '@/lib/db';
import { currentPerson } from '@/lib/auth';
import { actorOf, can } from '@/lib/permissions';
import { getFile } from '@/lib/storage';
import { sniffDocument, verifyReceiptSignature } from '@/lib/expenses';
import { audit } from '@/lib/audit';
import { binary, forbidden, notFound, unauthorized } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const url = new URL(req.url);
  const exp = await db.expense.findUnique({ where: { id } });
  if (!exp?.receiptKey) return notFound();

  const p = url.searchParams.get('p');
  const e = url.searchParams.get('e');
  const s = url.searchParams.get('s');
  let actorId: string;
  if (p && e && s) {
    if (p !== exp.personId || !verifyReceiptSignature(id, p, e, s)) return forbidden();
    actorId = p;
  } else {
    const me = await currentPerson();
    if (!me) return unauthorized();
    if (me.ensembleId !== exp.ensembleId || !can(actorOf(me), 'expenses.manage')) return forbidden();
    actorId = me.id;
  }
  const data = await getFile(exp.receiptKey);
  const kind = sniffDocument(data) ?? { mime: 'application/octet-stream', ext: 'bin' };
  await audit({ ensembleId: exp.ensembleId, actorId, action: 'receipt.view', entity: 'expense', entityId: id });
  return binary(data, { type: kind.mime, filename: exp.receiptName ?? `justificatif.${kind.ext}` });
}
