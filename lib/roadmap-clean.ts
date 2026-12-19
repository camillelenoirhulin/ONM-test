// Nettoyage du contenu d'une feuille de route reçu du navigateur (JSON non fiable) : types, longueurs, énumérations.
import { PLANNING_TYPES, ROADMAP_SECTIONS, TRAVEL_MODES } from './roadmap-meta';
import type { RoadmapContent } from './roadmap';

const MAX_LIST = 60;

function s(v: unknown, max = 300): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}
function opt(v: unknown, max = 300): string | undefined {
  const x = s(v, max);
  return x ? x : undefined;
}
function list(v: unknown): Record<string, unknown>[] {
  if (!Array.isArray(v)) return [];
  return v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object').slice(0, MAX_LIST);
}
function obj(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}
/** Seuls les liens http(s) sont conservés : pas de `javascript:` dans une feuille de route. */
function url(v: unknown): string | undefined {
  const x = s(v, 500);
  return /^https?:\/\//i.test(x) ? x : undefined;
}
function hhmm(v: unknown): string {
  const x = s(v, 8);
  return /^([01]?\d|2[0-3]):[0-5]\d$/.test(x) ? x.padStart(5, '0') : '';
}

export function cleanSections(raw: unknown[]): string[] {
  const valid = new Set<string>(ROADMAP_SECTIONS.map((r) => r.key));
  return [...new Set(raw.map(String))].filter((k) => valid.has(k));
}

export function cleanRoadmapContent(raw: unknown): RoadmapContent {
  const r = obj(raw);
  const g = obj(r.general);
  const v = obj(r.venue);
  const h = obj(r.hotel);
  const p = obj(r.partitions);
  const n = obj(r.notes);
  return {
    general: { artist: opt(g.artist), nature: opt(g.nature), logoUrl: url(g.logoUrl) },
    contacts: list(r.contacts)
      .map((c) => ({ role: s(c.role, 80), name: s(c.name, 120), phone: opt(c.phone, 40), email: opt(c.email, 120) }))
      .filter((c) => c.name || c.role),
    travel: list(r.travel)
      .map((t) => ({
        personId: opt(t.personId, 40),
        name: s(t.name, 120),
        direction: t.direction === 'RETOUR' ? ('RETOUR' as const) : ('ALLER' as const),
        mode: (TRAVEL_MODES as readonly string[]).includes(s(t.mode)) ? s(t.mode) : 'AUTRE',
        trainNo: opt(t.trainNo, 40),
        from: opt(t.from, 120),
        to: opt(t.to, 120),
        departure: opt(t.departure, 40),
        arrival: opt(t.arrival, 40),
        seat: opt(t.seat, 80),
        ticketUrl: url(t.ticketUrl),
      }))
      .filter((t) => t.from || t.to || t.departure || t.name),
    planning: list(r.planning)
      .map((l) => ({
        time: hhmm(l.time),
        event: s(l.event, 200),
        type: (PLANNING_TYPES as readonly string[]).includes(s(l.type)) ? s(l.type) : 'AUTRE',
        key: l.key === true,
      }))
      .filter((l) => l.time && l.event),
    venue: { name: opt(v.name), address: opt(v.address, 400), capacity: opt(v.capacity, 40), ticketsSold: opt(v.ticketsSold, 40) },
    hotel: {
      kind: opt(h.kind, 60),
      name: opt(h.name),
      address: opt(h.address, 400),
      phone: opt(h.phone, 40),
      checkin: opt(h.checkin, 60),
      checkout: opt(h.checkout, 60),
      mapUrl: url(h.mapUrl),
      breakfast: opt(h.breakfast, 120),
    },
    partitions: { note: opt(p.note, 1000), externalUrl: url(p.externalUrl) },
    notes: { public: opt(n.public, 5000), staff: opt(n.staff, 5000) },
  };
}
