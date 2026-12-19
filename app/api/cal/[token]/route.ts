// Agenda personnel (.ics) : dates affectées (confirmées) et dates demandées non refusées (provisoires).
// `/api/cal/<jeton du lien personnel>` ; pour un·e staff-musicien·ne connecté·e, `/api/cal/me`.
import { currentPerson } from '@/lib/auth';
import { memberFromToken } from '@/lib/member';
import { myDates } from '@/lib/member-data';
import { dateTypeLabel } from '@/lib/catalog';
import { text, notFound } from '@/lib/http';
import { isoDay } from '@/lib/utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const compact = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

/** Repli à 75 octets (RFC 5545), sans couper un caractère multi-octets. */
function fold(line: string): string {
  const bytes = Buffer.from(line, 'utf8');
  if (bytes.length <= 74) return line;
  const out: string[] = [];
  let cur = '';
  let n = 0;
  for (const ch of line) {
    const len = Buffer.byteLength(ch, 'utf8');
    if (n + len > (out.length ? 73 : 74)) {
      out.push(cur);
      cur = '';
      n = 0;
    }
    cur += ch;
    n += len;
  }
  out.push(cur);
  return out.join('\r\n ');
}

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const person = token === 'me' ? await currentPerson() : await memberFromToken(token);
  if (!person) return notFound();

  const dates = (await myDates(person)).filter((d) => d.assignment || (d.availability && d.availability.answer !== 'INDISPONIBLE'));
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Orchestre//Mon agenda//FR', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Orchestre', 'X-WR-TIMEZONE:Europe/Paris'];
  const stamp = compact(new Date());
  for (const d of dates) {
    const day = isoDay(d.date.date).replace(/-/g, '');
    const confirmed = !!d.assignment && d.date.status === 'VALIDEE';
    lines.push('BEGIN:VEVENT', `UID:${d.date.id}-${person.id}@orchestre`, `DTSTAMP:${stamp}`);
    if (d.date.startTime && /^\d{2}:\d{2}$/.test(d.date.startTime)) {
      // heure locale « flottante » : l'agenda l'affiche à l'heure indiquée, sans fuseau à gérer
      const [h, m] = d.date.startTime.split(':').map(Number);
      // durée par défaut : 3 h, sans déborder sur le lendemain
      const endH = Math.min(h + 3, 23);
      const endM = h + 3 > 23 ? 59 : m;
      lines.push(`DTSTART:${day}T${d.date.startTime.replace(':', '')}00`, `DTEND:${day}T${String(endH).padStart(2, '0')}${String(endM).padStart(2, '0')}00`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${day}`);
    }
    lines.push(
      `SUMMARY:${esc(`${confirmed ? '' : '(à confirmer) '}${dateTypeLabel(d.date.type)} · ${d.date.project.name}`)}`,
      `STATUS:${confirmed ? 'CONFIRMED' : 'TENTATIVE'}`,
    );
    const place = [d.date.venue, d.date.city].filter(Boolean).join(', ');
    if (place) lines.push(`LOCATION:${esc(place)}`);
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return text(lines.map(fold).join('\r\n') + '\r\n', { type: 'text/calendar; charset=utf-8', filename: 'orchestre.ics' });
}
