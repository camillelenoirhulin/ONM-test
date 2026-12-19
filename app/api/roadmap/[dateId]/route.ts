// Feuille de route en PDF : version complète pour le staff (session), version personnalisée pour la personne
// affectée (URL signée d'une heure, feuille publiée uniquement).
import { db } from '@/lib/db';
import { currentPerson } from '@/lib/auth';
import { actorOf, can } from '@/lib/permissions';
import { forMusician, parseRoadmap, roadmapPdf } from '@/lib/roadmap';
import { verifyRoadmapSignature } from '@/lib/member-data';
import { audit } from '@/lib/audit';
import { binary, forbidden, notFound, unauthorized } from '@/lib/http';
import { isoDay } from '@/lib/utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request, { params }: { params: Promise<{ dateId: string }> }) {
  const { dateId } = await params;
  const url = new URL(req.url);
  const date = await db.projectDate.findUnique({ where: { id: dateId }, include: { project: true, roadmap: true } });
  if (!date?.roadmap) return notFound();

  const p = url.searchParams.get('p');
  const e = url.searchParams.get('e');
  const s = url.searchParams.get('s');
  const parsed = parseRoadmap(date.roadmap);
  let audience: 'staff' | 'musician';
  let content = parsed.content;
  let actorId: string;
  if (p && e && s) {
    if (!verifyRoadmapSignature(dateId, p, e, s)) return forbidden();
    const assigned = await db.assignment.findUnique({ where: { dateId_personId: { dateId, personId: p } }, include: { person: true } });
    if (!assigned || assigned.person.archivedAt || !date.roadmap.publishedAt || date.status === 'ANNULEE') return forbidden();
    audience = 'musician';
    content = forMusician(content, p);
    actorId = p;
  } else {
    const me = await currentPerson();
    if (!me) return unauthorized();
    if (me.ensembleId !== date.ensembleId || !can(actorOf(me), 'projects.viewAll')) return forbidden();
    audience = 'staff';
    actorId = me.id;
  }
  const bytes = await roadmapPdf({ date, project: date.project, sections: parsed.sections, content, version: date.roadmap.version, audience });
  await audit({ ensembleId: date.ensembleId, actorId, action: 'roadmap.pdf', entity: 'date', entityId: dateId, meta: { audience } });
  return binary(bytes, { type: 'application/pdf', filename: `feuille-de-route-${isoDay(date.date)}.pdf` });
}
