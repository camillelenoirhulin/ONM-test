// F-IMP-01 — Analyse de fichiers existants : détection automatique du contenu (musicien·ne·s,
// planning de saison, liste d'œuvres) et conversion en lignes à vérifier avant toute création.
// F-PRJ-02 — Collage d'une liste de dates (même mécanique, même écran de vérification).
import { INSTRUMENTS, findInstrument, DATE_TYPES } from './catalog';
import { parseCsv } from './csv';
import { extractDay, normalizeText, parseDay, parseDuration } from './utils';

export type ImportKind = 'MEMBERS' | 'DATES' | 'WORKS';

const SYNONYMS: Record<string, string[]> = {
  lastName: ['nom', 'nom de famille', 'lastname', 'last name', 'surname'],
  firstName: ['prenom', 'firstname', 'first name', 'given name'],
  fullName: ['nom complet', 'nom prenom', 'prenom nom', 'name', 'musicien', 'musicienne', 'musicien ne', 'nom et prenom'],
  instrument: ['instrument', 'instruments', 'pupitre'],
  email: ['email', 'e mail', 'mail', 'courriel', 'adresse mail'],
  phone: ['telephone', 'tel', 'phone', 'portable', 'mobile'],
  date: ['date', 'jour', 'dates'],
  type: ['type', 'nature'],
  city: ['ville', 'city', 'localite'],
  venue: ['lieu', 'salle', 'venue'],
  comment: ['commentaire', 'comment', 'notes', 'note', 'remarque', 'remarques'],
  project: ['projet', 'project', 'production'],
  title: ['titre', 'title', 'oeuvre', 'piece', 'morceau'],
  composer: ['compositeur', 'composer', 'auteur', 'compositrice'],
  arranger: ['arrangeur', 'arrangeurs', 'arrangement', 'arr'],
  duration: ['duree', 'duration', 'minutes'],
  genre: ['genre', 'style'],
};

export function mapHeaders(headers: string[]): Record<number, string> {
  const map: Record<number, string> = {};
  const used = new Set<string>();
  headers.forEach((h, i) => {
    const n = normalizeText(h);
    for (const [field, syns] of Object.entries(SYNONYMS)) {
      if (!used.has(field) && syns.includes(n)) {
        map[i] = field;
        used.add(field);
        break;
      }
    }
  });
  return map;
}

export function detectKind(fields: string[]): { kind: ImportKind; score: number } | null {
  const has = (f: string) => fields.includes(f);
  const scores: [ImportKind, number][] = [
    ['MEMBERS', (has('firstName') || has('lastName') || has('fullName') ? 2 : 0) + (has('instrument') ? 2 : 0) + (has('email') ? 1 : 0) + (has('phone') ? 0.5 : 0)],
    ['DATES', (has('date') ? 3 : 0) + (has('type') ? 1 : 0) + (has('city') || has('venue') ? 1 : 0) + (has('project') ? 0.5 : 0)],
    ['WORKS', (has('title') ? 3 : 0) + (has('composer') ? 2 : 0) + (has('duration') ? 1 : 0) + (has('genre') ? 0.5 : 0)],
  ];
  scores.sort((a, b) => b[1] - a[1]);
  return scores[0][1] >= 3 ? { kind: scores[0][0], score: scores[0][1] } : null;
}

// ---------- Lignes typées ----------

export interface MemberRow {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  instruments: string[]; // clés d'instruments
  rawInstrument: string;
  warnings: string[];
}
export interface DateRow {
  date: string; // AAAA-MM-JJ
  type: string;
  city: string;
  venue: string;
  comment: string;
  project: string;
  warnings: string[];
}
export interface WorkRow {
  title: string;
  composer: string;
  arrangers: string;
  durationSec: number | null;
  genre: string;
  warnings: string[];
}

export function instrumentKeys(text: string): string[] {
  const keys = new Set<string>();
  for (const part of text.split(/[,/;+&]| et /i)) {
    const hit = findInstrument(normalizeText(part).split(' '));
    if (hit) keys.add(hit.key);
  }
  return [...keys];
}

export function parseMemberRows(rows: string[][], map: Record<number, string>): MemberRow[] {
  const idx = (f: string) => Object.entries(map).find(([, v]) => v === f)?.[0];
  const get = (r: string[], f: string) => {
    const i = idx(f);
    return i === undefined ? '' : (r[+i] ?? '').trim();
  };
  return rows.map((r) => {
    const warnings: string[] = [];
    let first = get(r, 'firstName');
    let last = get(r, 'lastName');
    const full = get(r, 'fullName');
    if (!first && !last && full) {
      const parts = full.split(/\s+/);
      first = parts[0] ?? '';
      last = parts.slice(1).join(' ');
      warnings.push('Nom complet scindé : prénom = premier mot (à vérifier).');
    }
    if (!first || !last) warnings.push('Nom ou prénom manquant.');
    const email = get(r, 'email');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) warnings.push('Adresse e-mail invalide.');
    const rawInstrument = get(r, 'instrument');
    const instruments = instrumentKeys(rawInstrument);
    if (rawInstrument && !instruments.length) warnings.push(`Instrument non reconnu : « ${rawInstrument} ».`);
    return { firstName: first, lastName: last, email, phone: get(r, 'phone'), instruments, rawInstrument, warnings };
  });
}

export function typeCodeFrom(text: string): string | null {
  const t = normalizeText(text);
  if (!t) return null;
  const byCode = DATE_TYPES.find((d) => d.code.toLowerCase() === t);
  if (byCode) return byCode.code;
  if (/repetition publique|rep publique|\brp\b/.test(t)) return 'RP';
  if (/repetition|\brep\b|\bresidence\b|filage|balance/.test(t)) return 'R';
  if (/scolaire|ecole|college|lycee|classe|\beac\b/.test(t)) return 'EAC';
  if (/manif|desob|action|cortege/.test(t)) return 'M';
  if (/tournage|captation|enregistrement|clip/.test(t)) return 'T';
  if (/concert|spectacle|festival|recital|soiree/.test(t)) return 'C';
  return null;
}

export function parseDateRows(rows: string[][], map: Record<number, string>): DateRow[] {
  const idx = (f: string) => Object.entries(map).find(([, v]) => v === f)?.[0];
  const get = (r: string[], f: string) => {
    const i = idx(f);
    return i === undefined ? '' : (r[+i] ?? '').trim();
  };
  return rows.map((r) => {
    const warnings: string[] = [];
    const d = parseDay(get(r, 'date'));
    if (!d) warnings.push('Date illisible.');
    const typeText = get(r, 'type');
    let type = typeCodeFrom(typeText);
    if (!type) {
      type = 'R';
      warnings.push(typeText ? `Type « ${typeText} » non reconnu : répétition par défaut.` : 'Type absent : répétition par défaut.');
    }
    return {
      date: d ? d.toISOString().slice(0, 10) : '',
      type,
      city: get(r, 'city'),
      venue: get(r, 'venue'),
      comment: get(r, 'comment'),
      project: get(r, 'project'),
      warnings,
    };
  });
}

export function parseWorkRows(rows: string[][], map: Record<number, string>): WorkRow[] {
  const idx = (f: string) => Object.entries(map).find(([, v]) => v === f)?.[0];
  const get = (r: string[], f: string) => {
    const i = idx(f);
    return i === undefined ? '' : (r[+i] ?? '').trim();
  };
  return rows.map((r) => {
    const warnings: string[] = [];
    const title = get(r, 'title');
    if (!title) warnings.push('Titre manquant.');
    const dur = get(r, 'duration');
    const durationSec = dur ? parseDuration(dur) : null;
    if (dur && durationSec === null) warnings.push(`Durée illisible : « ${dur} ».`);
    return { title, composer: get(r, 'composer'), arrangers: get(r, 'arranger'), durationSec, genre: get(r, 'genre'), warnings };
  });
}

export interface Analysis {
  kind: ImportKind;
  headers: string[];
  fields: string[]; // champ reconnu pour chaque colonne ('' si inconnu)
  members?: MemberRow[];
  dates?: DateRow[];
  works?: WorkRow[];
}

/** Analyse un tableur (CSV) : détecte le contenu, convertit les lignes, signale les anomalies. */
export function analyzeTable(text: string, forceKind?: ImportKind): Analysis | { error: string } {
  const table = parseCsv(text);
  if (table.length < 2) return { error: 'Le fichier doit contenir une ligne d’en-têtes et au moins une ligne de données.' };
  const [headers, ...rows] = table;
  const map = mapHeaders(headers);
  const fields = headers.map((_, i) => map[i] ?? '');
  const det = detectKind(Object.values(map));
  const kind = forceKind ?? det?.kind;
  if (!kind) return { error: 'Contenu non reconnu : colonnes attendues, par exemple « Nom, Prénom, Instrument », « Date, Type, Ville » ou « Titre, Compositeur ».' };
  const base: Analysis = { kind, headers, fields };
  if (kind === 'MEMBERS') base.members = parseMemberRows(rows, map);
  if (kind === 'DATES') base.dates = parseDateRows(rows, map);
  if (kind === 'WORKS') base.works = parseWorkRows(rows, map);
  return base;
}

// ---------- Collage d'une liste de dates (une date par ligne) ----------

/**
 * « 12/03/2027 C Paris Salle Pleyel », « 2027-03-12; répétition; Lyon; Studio », « samedi 12 mars 2027 – concert – Paris ».
 * Le texte restant après la date et le type est découpé : ville, lieu, commentaire.
 */
export function parsePastedDates(text: string): DateRow[] {
  const out: DateRow[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const warnings: string[] = [];
    const found = extractDay(line);
    if (!found) {
      out.push({ date: '', type: 'R', city: '', venue: '', comment: line.trim(), project: '', warnings: ['Date introuvable dans cette ligne.'] });
      continue;
    }
    let rest = found.rest.replace(/\b(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|lun|mar|mer|jeu|ven|sam|dim)\.?\b/gi, ' ');
    const parts = rest
      .split(/\s*[;|\t,–—]\s*|\s+-\s+/)
      .map((p) => p.trim())
      .filter(Boolean);
    let type: string | null = null;
    const others: string[] = [];
    for (const p of parts) {
      if (!type) {
        const t = typeCodeFrom(p);
        if (t) {
          type = t;
          continue;
        }
      }
      others.push(p);
    }
    // forme « 12/03/2027 C Paris » sans séparateur : le code de type est le premier mot
    if (!type && others.length) {
      const words = others[0].split(/\s+/);
      const t = words.length > 1 ? typeCodeFrom(words[0]) : null;
      if (t && DATE_TYPES.some((d) => d.code.toLowerCase() === words[0].toLowerCase())) {
        type = t;
        others[0] = words.slice(1).join(' ');
      }
    }
    if (!type) {
      type = 'R';
      warnings.push('Type non précisé : répétition par défaut.');
    }
    const [city = '', venue = '', ...more] = others;
    out.push({ date: found.date.toISOString().slice(0, 10), type, city, venue, comment: more.join(' · '), project: '', warnings });
  }
  return out;
}

// Pour les tests et l'écran de vérification : instruments connus (clés)
export const KNOWN_INSTRUMENT_KEYS = INSTRUMENTS.map((i) => i.key);
