// Réponses HTTP des routes d'API : fichiers, JSON, refus. Jamais de mise en cache des données personnelles.
import { safeFilename } from './utils';

const PRIVATE = {
  'Cache-Control': 'private, no-store, max-age=0',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

/** Copie les octets dans un ArrayBuffer autonome (un Buffer Node peut partager un grand tampon). */
function toArrayBuffer(data: Uint8Array): ArrayBuffer {
  const ab = new ArrayBuffer(data.byteLength);
  new Uint8Array(ab).set(data);
  return ab;
}

export function binary(data: Uint8Array, opts: { type: string; filename?: string; download?: boolean }): Response {
  const headers: Record<string, string> = { ...PRIVATE, 'Content-Type': opts.type, 'Content-Length': String(data.byteLength) };
  if (opts.filename) {
    const clean = safeFilename(opts.filename);
    // `filename` en ASCII pour les anciens clients, `filename*` pour le nom exact
    const ascii = clean.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '_');
    headers['Content-Disposition'] = `${opts.download ? 'attachment' : 'inline'}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(clean)}`;
  }
  return new Response(toArrayBuffer(data), { status: 200, headers });
}

export function text(body: string, opts: { type: string; filename?: string }): Response {
  return binary(new TextEncoder().encode(body), { ...opts, download: true });
}

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { ...PRIVATE, 'Content-Type': 'application/json; charset=utf-8' } });
}

export const forbidden = () => json({ error: 'Accès refusé' }, 403);
export const notFound = () => json({ error: 'Introuvable' }, 404);
export const unauthorized = () => json({ error: 'Connexion requise' }, 401);
