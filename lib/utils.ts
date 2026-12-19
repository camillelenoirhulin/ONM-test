// Utilitaires partagés (dates, JSON, formats). Aucune dépendance à Next ou à Prisma.

export const TZ = 'Europe/Paris';

export function parseJson<T>(s: string | null | undefined, fallback: T): T {
  if (!s) return fallback;
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
}

export function splitCsv(s: string | null | undefined): string[] {
  return (s ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
}

export function first(v: string | string[] | undefined | null): string | undefined {
  if (Array.isArray(v)) return v[0];
  return v ?? undefined;
}

export function normalizeText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/œ/gi, 'oe')
    .replace(/æ/gi, 'ae')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// ---------- Dates ----------
// Les jours d'événement sont stockés à 12:00 UTC : l'affichage en UTC donne toujours le bon jour.

const MONTHS = [
  'janvier',
  'fevrier',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'aout',
  'septembre',
  'octobre',
  'novembre',
  'decembre',
];

export function makeDay(y: number, m: number, d: number): Date | null {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d, 12));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt;
}

/** Accepte AAAA-MM-JJ, JJ/MM/AAAA, JJ/MM/AA, JJ.MM.AAAA, JJ-MM-AAAA et « 12 mars 2027 ». */
export function parseDay(input: string | null | undefined): Date | null {
  if (!input) return null;
  const s = input.trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return makeDay(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4}|\d{2})$/);
  if (m) {
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    return makeDay(y, +m[2], +m[1]);
  }
  m = normalizeText(s).match(/^(?:[a-z]+ )?(\d{1,2})(?:er)? ([a-z]+) (\d{4})$/);
  if (m) {
    const mi = MONTHS.indexOf(m[2]);
    if (mi >= 0) return makeDay(+m[3], mi + 1, +m[1]);
  }
  return null;
}

/** Cherche une date quelque part dans une ligne de texte. Retourne la date et le texte restant. */
export function extractDay(line: string): { date: Date; rest: string } | null {
  const patterns: RegExp[] = [
    /\b(\d{4}-\d{1,2}-\d{1,2})\b/,
    /\b(\d{1,2}[/.]\d{1,2}[/.](?:\d{4}|\d{2}))\b/,
    /\b(\d{1,2}(?:er)?\s+(?:janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[uû]t|septembre|octobre|novembre|d[ée]cembre)\s+\d{4})\b/i,
  ];
  for (const re of patterns) {
    const m = line.match(re);
    if (m) {
      const d = parseDay(m[1]);
      if (d) return { date: d, rest: (line.slice(0, m.index) + ' ' + line.slice((m.index ?? 0) + m[0].length)).trim() };
    }
  }
  return null;
}

export function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Aujourd'hui (jour civil à Paris) à 12:00 UTC, comparable aux jours d'événement. */
export function today(): Date {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const [y, m, d] = parts.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12));
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getTime() + n * 86400000);
}

const dayFmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const dayLongFmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const shortFmt = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
const dtFmt = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: TZ });

export const fmtDay = (d: Date | null | undefined) => (d ? dayFmt.format(d) : '—');
export const fmtDayLong = (d: Date | null | undefined) => (d ? dayLongFmt.format(d) : '—');
export const fmtShort = (d: Date | null | undefined) => (d ? shortFmt.format(d) : '—');
export const fmtDateTime = (d: Date | null | undefined) => (d ? dtFmt.format(d) : '—');

// ---------- Personnes ----------
export function fullName(p: { firstName: string; lastName: string }): string {
  return `${p.firstName} ${p.lastName}`.trim();
}
export function usualFirst(p: { firstName: string; usualName?: string | null }): string {
  return p.usualName?.trim() || p.firstName;
}

// ---------- Montants, tailles ----------
export function centsToEur(cents: number): string {
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(cents / 100);
}
/** « 12,50 » ou « 12.5 » → 1250. Retourne null si invalide ou ≤ 0. */
export function eurToCents(input: string): number | null {
  const s = input.replace(/\s/g, '').replace('€', '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const n = Math.round(parseFloat(s) * 100);
  return n > 0 ? n : null;
}
export function formatBytes(n: number): string {
  if (n < 1024) return `${n} o`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} Ko`;
  return `${(n / 1024 / 1024).toFixed(1)} Mo`;
}
export function fmtDuration(sec: number | null | undefined): string {
  if (!sec) return '—';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h ? `${h} h ${String(m).padStart(2, '0')} min` : `${m}:${String(s).padStart(2, '0')}`;
}
/** « 7:30 », « 07:30 », « 7 » (minutes), « 450 s » → secondes. */
export function parseDuration(input: string | null | undefined): number | null {
  if (!input) return null;
  const s = input.trim().toLowerCase();
  let m = s.match(/^(\d+):(\d{1,2})$/);
  if (m) return +m[1] * 60 + +m[2];
  m = s.match(/^(\d+)\s*(?:min|m|')?$/);
  if (m) return +m[1] * 60;
  m = s.match(/^(\d+)\s*s$/);
  if (m) return +m[1];
  return null;
}

export function safeFilename(name: string): string {
  return name.replace(/[^\p{L}\p{N}._ -]+/gu, '_').slice(0, 120) || 'fichier';
}

/** Ajoute un message flash (ok / err) à un chemin. */
export function flash(path: string, kind: 'ok' | 'err', message: string): string {
  return `${path}${path.includes('?') ? '&' : '?'}${kind}=${encodeURIComponent(message)}`;
}

export function str(fd: FormData, name: string): string {
  const v = fd.get(name);
  return typeof v === 'string' ? v.trim() : '';
}
export function optStr(fd: FormData, name: string): string | null {
  const v = str(fd, name);
  return v ? v : null;
}
export function int(fd: FormData, name: string): number | null {
  const v = str(fd, name);
  if (!/^-?\d+$/.test(v)) return null;
  return parseInt(v, 10);
}
export function bool(fd: FormData, name: string): boolean {
  const v = fd.get(name);
  return v === 'on' || v === 'true' || v === '1';
}
