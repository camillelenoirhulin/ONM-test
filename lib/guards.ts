// Chargement d'entités avec contrôle d'appartenance à l'ensemble (cloisonnement, §6).
import { notFound } from 'next/navigation';
import { db } from './db';

export async function projectOr404(ensembleId: string, id: string) {
  const p = await db.project.findFirst({ where: { id, ensembleId } });
  if (!p) notFound();
  return p;
}

export async function dateOr404(ensembleId: string, id: string) {
  const d = await db.projectDate.findFirst({ where: { id, ensembleId }, include: { project: true } });
  if (!d) notFound();
  return d;
}

export async function personOr404(ensembleId: string, id: string) {
  const p = await db.person.findFirst({ where: { id, ensembleId } });
  if (!p) notFound();
  return p;
}

export async function pieceOr404(ensembleId: string, id: string) {
  const p = await db.piece.findFirst({ where: { id, ensembleId } });
  if (!p) notFound();
  return p;
}
