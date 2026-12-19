// Distribution d'une partition (F-PAR-05, F-PAR-06) : URL signée d'une heure OU session staff, droits revérifiés
// à chaque requête, filigrane nominatif, journal d'audit, aucune mise en cache.
import type { Person } from '@prisma/client';
import { db } from '@/lib/db';
import { currentPerson } from '@/lib/auth';
import { actorOf, can } from '@/lib/permissions';
import { getFile } from '@/lib/storage';
import { canMusicianView, verifyScoreSignature } from '@/lib/scores';
import { watermarkPdf } from '@/lib/pdfdoc';
import { audit } from '@/lib/audit';
import { binary, forbidden, json, notFound } from '@/lib/http';
import { fullName, isoDay } from '@/lib/utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const url = new URL(req.url);
  const file = await db.scoreFile.findUnique({ where: { id } });
  if (!file) return notFound();

  const p = url.searchParams.get('p');
  const e = url.searchParams.get('e');
  const s = url.searchParams.get('s');
  let viewer: Person;
  let staff = false;
  if (p && e && s) {
    if (!verifyScoreSignature(id, p, e, s)) return forbidden();
    const person = await db.person.findUnique({ where: { id: p } });
    if (!person || person.archivedAt || !person.isMusician || person.ensembleId !== file.ensembleId) return forbidden();
    // les droits peuvent avoir changé depuis l'émission de l'URL : on revérifie
    if (!(await canMusicianView(person, id))) return forbidden();
    viewer = person;
  } else {
    const me = await currentPerson();
    if (!me) return json({ error: 'Connexion requise' }, 401);
    if (me.ensembleId !== file.ensembleId || !can(actorOf(me), 'scores.viewAll')) return forbidden();
    viewer = me;
    staff = true;
  }

  let bytes: Uint8Array;
  try {
    // on ne distribue jamais un PDF sans filigrane : si le filigrane échoue, la requête échoue
    bytes = await watermarkPdf(await getFile(file.storageKey), `${fullName(viewer)} · ${isoDay(new Date())}${staff ? ' · staff' : ''}`);
  } catch (err) {
    console.error('[score] filigrane impossible', id, err);
    return json({ error: 'Fichier illisible' }, 500);
  }
  await audit({
    ensembleId: file.ensembleId,
    actorId: viewer.id,
    action: staff ? 'score.view.staff' : 'score.view',
    entity: 'score',
    entityId: id,
    meta: { download: url.searchParams.get('dl') === '1' },
  });
  const name = file.originalName.toLowerCase().endsWith('.pdf') ? file.originalName : `${file.originalName}.pdf`;
  return binary(bytes, { type: 'application/pdf', filename: name, download: url.searchParams.get('dl') === '1' });
}
