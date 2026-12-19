// Enregistrement de référence d'une pièce (écoute côté staff). Les musicien·ne·s passent par les liens d'écoute de la fiche.
import { db } from '@/lib/db';
import { currentPerson } from '@/lib/auth';
import { getFile } from '@/lib/storage';
import { binary, forbidden, notFound, unauthorized } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await currentPerson();
  if (!me) return unauthorized();
  const audio = await db.pieceAudio.findUnique({ where: { id }, include: { piece: true } });
  if (!audio) return notFound();
  if (audio.piece.ensembleId !== me.ensembleId) return forbidden();
  const data = await getFile(audio.storageKey);
  const ext = audio.name.split('.').pop()?.toLowerCase();
  const type = ext === 'mp3' ? 'audio/mpeg' : ext === 'wav' ? 'audio/wav' : ext === 'm4a' ? 'audio/mp4' : ext === 'ogg' ? 'audio/ogg' : 'application/octet-stream';
  return binary(data, { type, filename: audio.name, download: true });
}
