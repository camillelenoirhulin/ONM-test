// F-PRO-04 — Détection de la nomenclature : à partir du nom d'un fichier de partition, retrouver
// le morceau (numéro, titre) et la partie (instrument, numéro, prénom ou rôle).
// Exemples reconnus :
//   « 03 - Danse macabre - Violon 2.pdf »     « 03_Danse_Macabre_Flute1.pdf »
//   « Danse macabre - Trompette en Sib 1 - Jean.pdf »     « 05-Ouverture-Cor 3.pdf »
//   « 03 - Danse macabre - Conducteur.pdf »   « Danse macabre - COMPLET.pdf »
import { findInstrument, instrumentByKey, instrumentLabel, sectionFor, type PupitreKey } from './catalog';
import { normalizeText } from './utils';

export interface ParsedScoreName {
  kind: 'PART' | 'CONDUCTOR' | 'FULL';
  pieceNumber: number | null;
  title: string | null;
  instrumentKey: string | null;
  partNumber: number | null;
  personHint: string | null;
  partLabel: string;
  pupitre: PupitreKey;
  sectionKey: string | null;
  confidence: number; // 0..1
}

const ROMAN: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6 };
// mots qui qualifient l'instrument sans être un nom de personne
const QUALIFIERS = new Set(['en', 'sib', 'si', 'b', 'bb', 'fa', 'f', 'mib', 'eb', 'ut', 'do', 'c', 'la', 'a', 're', 'd', 'in', 'bemol', 'dieze', 'aigu', 'grave', 'solo', 'et', 'ou', 'tutti', 'er', 'e', 'eme', 'ere', 'nd', 'partie', 'part', 'voix', 'pour']);

// mots-clés (normalisés) qui désignent le PDF complet ou le conducteur plutôt qu'une partie
const FULL_KW = ['parties completes', 'toutes les parties', 'all parts', 'full parts', 'complet', 'complete', 'integral', 'integrale', 'tutti'];
const COND_KW = ['partition generale', 'full score', 'conducteur', 'partitura', 'score', 'direction'];

/** Mot-clé (le plus long) qui forme un segment entier ou termine le nom, sinon null. */
function trailingKeyword(norm: string, segNorms: string[], list: string[]): string | null {
  const sorted = [...list].sort((a, b) => b.length - a.length);
  for (const k of sorted) if (segNorms.includes(k) || norm === k || norm.endsWith(` ${k}`)) return k;
  return null;
}

interface Tok {
  raw: string;
  norm: string;
}

function tokenize(s: string): Tok[] {
  const spaced = s.replace(/(\p{L})(\p{N})/gu, '$1 $2').replace(/(\p{N})(\p{L})/gu, '$1 $2');
  return spaced
    .split(/[^\p{L}\p{N}]+/u)
    .map((raw) => ({ raw, norm: normalizeText(raw) }))
    .filter((t) => t.norm);
}

function numeral(tok: string): number | null {
  if (/^\d{1,2}$/.test(tok)) return parseInt(tok, 10);
  return ROMAN[tok] ?? null;
}

export function parseScoreFilename(filename: string): ParsedScoreName {
  const base = filename.replace(/\.[A-Za-z0-9]{1,5}$/, '');
  const raw = base.replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();

  // 1. numéro de morceau en tête
  let pieceNumber: number | null = null;
  let rest = raw;
  const m = raw.match(/^n[°o]\s*(\d{1,3})\s*[-–—.):]?\s*(.+)$/i) ?? raw.match(/^(\d{1,3})\s*[-–—.):]\s*(.+)$/) ?? raw.match(/^(0\d{1,2})\s+(.+)$/);
  if (m) {
    pieceNumber = parseInt(m[1], 10);
    rest = m[2].trim();
  }

  // 2. segments séparés par « - », « – », « | »
  let segs = rest
    .split(/\s+[-–—|]\s+|\s*\|\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (segs.length === 1 && /[-–—]/.test(rest) && !/\s[-–—]\s/.test(rest)) {
    const alt = rest
      .split(/[-–—]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (alt.length >= 3 || (pieceNumber !== null && alt.length >= 2)) segs = alt;
  }

  // 3. nature du fichier : le mot-clé doit former un segment entier ou terminer le nom
  //    (« Film score suite - Violon 1 » reste une partie de violon)
  const normAll = normalizeText(rest);
  const segNorms = segs.map(normalizeText);
  const fullKw = trailingKeyword(normAll, segNorms, FULL_KW);
  const condKw = fullKw ? null : trailingKeyword(normAll, segNorms, COND_KW);
  const kind: ParsedScoreName['kind'] = fullKw ? 'FULL' : condKw ? 'CONDUCTOR' : 'PART';

  if (kind !== 'PART') {
    const kw = (fullKw ?? condKw) as string;
    const cleaned: string[] = [];
    segs.forEach((s, i) => {
      if (segNorms[i] === kw) return; // segment entier : on le retire
      if (i === segs.length - 1 && segNorms[i].endsWith(` ${kw}`)) {
        const words = s.split(/\s+/);
        cleaned.push(words.slice(0, Math.max(0, words.length - kw.split(' ').length)).join(' '));
      } else cleaned.push(s);
    });
    const title = cleaned.filter(Boolean).join(' - ') || null;
    return {
      kind,
      pieceNumber,
      title,
      instrumentKey: null,
      partNumber: null,
      personHint: null,
      partLabel: kind === 'CONDUCTOR' ? 'Conducteur' : 'PDF complet (à découper)',
      pupitre: kind === 'CONDUCTOR' ? 'DIRECTION' : 'AUTRES',
      sectionKey: null,
      confidence: title ? 0.8 : 0.5,
    };
  }

  // 4. segment de la partie : le dernier qui contient un instrument
  let partIdx = -1;
  let toks: Tok[] = [];
  let inst: { key: string; start: number; end: number } | null = null;
  for (let i = segs.length - 1; i >= 0; i--) {
    toks = tokenize(segs[i]);
    inst = findInstrument(toks.map((t) => t.norm));
    if (inst) {
      partIdx = i;
      break;
    }
  }

  if (!inst || partIdx < 0) {
    return {
      kind: 'PART',
      pieceNumber,
      title: segs.join(' - ') || null,
      instrumentKey: null,
      partNumber: null,
      personHint: null,
      partLabel: '',
      pupitre: 'AUTRES',
      sectionKey: null,
      confidence: 0.1,
    };
  }

  const titleParts = segs.slice(0, partIdx);
  const pre = toks.slice(0, inst.start).map((t) => t.raw);
  if (pre.length) titleParts.push(pre.join(' '));
  const title = titleParts.join(' - ').trim() || null;

  // numéro de partie et nom de personne : mots situés après l'instrument, puis segments suivants
  const after = toks.slice(inst.end);
  let partNumber: number | null = null;
  const nameWords: string[] = [];
  for (const t of after) {
    const n = numeral(t.norm);
    if (n !== null && partNumber === null) partNumber = n;
    else if (n !== null) continue;
    else if (!QUALIFIERS.has(t.norm)) nameWords.push(t.raw);
  }
  for (const s of segs.slice(partIdx + 1)) nameWords.push(...tokenize(s).map((t) => t.raw));
  const personHint = nameWords.length && nameWords.length <= 3 ? nameWords.join(' ') : null;

  const instrument = instrumentByKey(inst.key)!;
  const label = `${instrumentLabel(inst.key)}${partNumber ? ` ${partNumber}` : ''}${personHint ? ` — ${personHint}` : ''}`;
  const confidence = Math.min(1, 0.4 + (partNumber ? 0.2 : 0) + (title ? 0.2 : 0) + (pieceNumber !== null ? 0.1 : 0) + 0.1);

  return {
    kind: 'PART',
    pieceNumber,
    title,
    instrumentKey: inst.key,
    partNumber,
    personHint,
    partLabel: label,
    pupitre: instrument.pupitre,
    sectionKey: sectionFor(inst.key, partNumber),
    confidence,
  };
}

/** Similarité de titres (0..1) : insensible à la casse, aux accents et à la ponctuation. */
export function titleSimilarity(a: string | null | undefined, b: string | null | undefined): number {
  if (!a || !b) return 0;
  const A = new Set(normalizeText(a).split(' ').filter((w) => w.length > 1));
  const B = new Set(normalizeText(b).split(' ').filter((w) => w.length > 1));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  const jaccard = inter / (A.size + B.size - inter);
  const containment = inter / Math.min(A.size, B.size);
  return Math.max(jaccard, containment * 0.9);
}

/** Retrouve la partie d'après l'en-tête d'une page de PDF complet (« VIOLON II », « Flûte 1 »). */
export function parsePageHeader(text: string): { instrumentKey: string | null; partNumber: number | null; conductor: boolean } {
  const head = text.slice(0, 240);
  const norm = normalizeText(head);
  const conductor = /\b(partition generale|conducteur|full score|partitura)\b/.test(norm.split(' ').slice(0, 12).join(' '));
  const toks = tokenize(head).slice(0, 10);
  const inst = findInstrument(toks.map((t) => t.norm));
  if (!inst) return { instrumentKey: null, partNumber: null, conductor };
  let partNumber: number | null = null;
  for (const t of toks.slice(inst.end, inst.end + 2)) {
    const n = numeral(t.norm);
    if (n !== null) {
      partNumber = n;
      break;
    }
  }
  return { instrumentKey: inst.key, partNumber, conductor };
}
