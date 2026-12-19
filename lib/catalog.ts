// Catalogue métier : pupitres, instruments, sections, dispositions, types et statuts de dates, rôles.
import { normalizeText, parseJson } from './utils';

// ---------- Pupitres et groupes ----------
export const PUPITRES = [
  { key: 'DIRECTION', label: 'Direction' },
  { key: 'CORDES', label: 'Cordes' },
  { key: 'BOIS', label: 'Bois' },
  { key: 'CUIVRES', label: 'Cuivres' },
  { key: 'PERCUSSIONS', label: 'Percussions' },
  { key: 'CHANT', label: 'Chant / chœur' },
  { key: 'AUTRES', label: 'Autres' },
] as const;
export type PupitreKey = (typeof PUPITRES)[number]['key'];
export const pupitreLabel = (k: string) => PUPITRES.find((p) => p.key === k)?.label ?? k;

/** Groupes d'instruments d'un·e chef·fe de pupitre (cordes, bois, cuivres, percussions, autres). Le chant est rattaché à « autres » (§12, point 4 à valider). */
export const GROUPS = [
  { key: 'CORDES', label: 'Cordes' },
  { key: 'BOIS', label: 'Bois' },
  { key: 'CUIVRES', label: 'Cuivres' },
  { key: 'PERCUSSIONS', label: 'Percussions' },
  { key: 'AUTRES', label: 'Autres' },
] as const;
export const groupLabel = (k: string) => GROUPS.find((g) => g.key === k)?.label ?? k;
export function groupOfPupitre(p: string): string {
  return p === 'DIRECTION' || p === 'CHANT' ? 'AUTRES' : p;
}

// ---------- Instruments ----------
export interface Instrument {
  key: string;
  label: string;
  pupitre: PupitreKey;
  aliases: string[]; // formes normalisées (sans accent, minuscules)
}

export const INSTRUMENTS: Instrument[] = [
  { key: 'chef', label: "Chef·fe d'orchestre", pupitre: 'DIRECTION', aliases: ['chef', 'chef d orchestre', 'direction', 'chef de choeur'] },
  { key: 'violon', label: 'Violon', pupitre: 'CORDES', aliases: ['violon', 'violons', 'vln', 'violin'] },
  { key: 'alto', label: 'Alto', pupitre: 'CORDES', aliases: ['alto', 'altos', 'viola'] },
  { key: 'violoncelle', label: 'Violoncelle', pupitre: 'CORDES', aliases: ['violoncelle', 'violoncelles', 'cello', 'celli', 'vc', 'vcelle'] },
  { key: 'contrebasse', label: 'Contrebasse', pupitre: 'CORDES', aliases: ['contrebasse', 'contrebasses', 'cb', 'double bass', 'contrabass'] },
  { key: 'harpe', label: 'Harpe', pupitre: 'CORDES', aliases: ['harpe', 'harp'] },
  { key: 'guitare', label: 'Guitare', pupitre: 'CORDES', aliases: ['guitare', 'guitar', 'guitare electrique', 'basse electrique'] },
  { key: 'piccolo', label: 'Piccolo', pupitre: 'BOIS', aliases: ['piccolo', 'petite flute'] },
  { key: 'flute', label: 'Flûte', pupitre: 'BOIS', aliases: ['flute', 'flutes', 'fl', 'flauto', 'flute traversiere'] },
  { key: 'hautbois', label: 'Hautbois', pupitre: 'BOIS', aliases: ['hautbois', 'htb', 'ob', 'oboe'] },
  { key: 'cor_anglais', label: 'Cor anglais', pupitre: 'BOIS', aliases: ['cor anglais'] },
  { key: 'clarinette', label: 'Clarinette', pupitre: 'BOIS', aliases: ['clarinette', 'clarinettes', 'clar', 'cl', 'clarinet'] },
  { key: 'clarinette_basse', label: 'Clarinette basse', pupitre: 'BOIS', aliases: ['clarinette basse', 'cl basse', 'bass clarinet'] },
  { key: 'basson', label: 'Basson', pupitre: 'BOIS', aliases: ['basson', 'bassons', 'bn', 'bsn', 'fagott', 'bassoon'] },
  { key: 'contrebasson', label: 'Contrebasson', pupitre: 'BOIS', aliases: ['contrebasson', 'contrabassoon'] },
  {
    key: 'saxophone',
    label: 'Saxophone',
    pupitre: 'BOIS',
    aliases: ['saxophone', 'saxophones', 'sax', 'saxo', 'sax alto', 'sax tenor', 'sax baryton', 'sax soprano', 'saxophone alto', 'saxophone tenor', 'saxophone baryton', 'saxophone soprano', 'saxo alto', 'saxo tenor', 'saxo baryton'],
  },
  { key: 'cor', label: 'Cor', pupitre: 'CUIVRES', aliases: ['cor', 'cors', 'cor en fa', 'horn', 'hn'] },
  { key: 'trompette', label: 'Trompette', pupitre: 'CUIVRES', aliases: ['trompette', 'trompettes', 'tpt', 'trp', 'trumpet', 'cornet', 'bugle'] },
  { key: 'trombone', label: 'Trombone', pupitre: 'CUIVRES', aliases: ['trombone', 'trombones', 'tbn', 'trb', 'trombone basse'] },
  { key: 'euphonium', label: 'Euphonium', pupitre: 'CUIVRES', aliases: ['euphonium', 'baryton', 'bariton'] },
  { key: 'tuba', label: 'Tuba', pupitre: 'CUIVRES', aliases: ['tuba', 'tubas', 'sousaphone'] },
  { key: 'timbales', label: 'Timbales', pupitre: 'PERCUSSIONS', aliases: ['timbale', 'timbales', 'timp', 'timpani'] },
  {
    key: 'percussions',
    label: 'Percussions',
    pupitre: 'PERCUSSIONS',
    aliases: ['percussion', 'percussions', 'perc', 'batterie', 'caisse claire', 'grosse caisse', 'cymbales', 'triangle', 'xylophone', 'glockenspiel', 'marimba', 'vibraphone', 'tambour'],
  },
  { key: 'piano', label: 'Piano / clavier', pupitre: 'AUTRES', aliases: ['piano', 'clavier', 'celesta', 'orgue', 'accordeon'] },
  { key: 'chant', label: 'Chant', pupitre: 'CHANT', aliases: ['chant', 'choeur', 'soprano', 'mezzo', 'tenor', 'baryton chant', 'choristes'] },
  { key: 'autre', label: 'Autre', pupitre: 'AUTRES', aliases: ['autre'] },
];

export const instrumentByKey = (k: string | null | undefined) => INSTRUMENTS.find((i) => i.key === k);
export const instrumentLabel = (k: string | null | undefined) => instrumentByKey(k)?.label ?? k ?? '—';

/** Pupitre d'une personne, déduit de son instrument principal (ou du premier instrument). */
export function pupitreOfPerson(p: { mainInstrument?: string | null; instruments?: string | null }): PupitreKey {
  const key = p.mainInstrument || (p.instruments ?? '').split(',')[0]?.trim();
  return instrumentByKey(key)?.pupitre ?? 'AUTRES';
}
export const groupOfPerson = (p: { mainInstrument?: string | null; instruments?: string | null }) => groupOfPupitre(pupitreOfPerson(p));

interface AliasEntry {
  key: string;
  tokens: string[];
}
const ALIAS_ENTRIES: AliasEntry[] = INSTRUMENTS.flatMap((i) => i.aliases.map((a) => ({ key: i.key, tokens: normalizeText(a).split(' ') })));

/**
 * Cherche un instrument dans une liste de mots normalisés. Garde la correspondance la plus longue
 * (« sax alto » l'emporte sur « alto », « cor anglais » sur « cor »), à égalité la plus à droite
 * (« Concerto pour flûte — Flûte 1 » → la partie, pas le titre).
 */
export function findInstrument(tokens: string[]): { key: string; start: number; end: number } | null {
  let best: { key: string; start: number; end: number } | null = null;
  for (let i = 0; i < tokens.length; i++) {
    for (const e of ALIAS_ENTRIES) {
      if (i + e.tokens.length > tokens.length) continue;
      if (e.tokens.every((t, j) => tokens[i + j] === t)) {
        const len = e.tokens.length;
        if (!best || len > best.end - best.start || (len === best.end - best.start && i >= best.start)) {
          best = { key: e.key, start: i, end: i + len };
        }
      }
    }
  }
  return best;
}

// ---------- Sections (pupitres de la scène, avec effectif cible) ----------
export interface Section {
  key: string;
  label: string;
  instrument: string; // clé d'instrument qui peut occuper la section
  pupitre: PupitreKey;
}
export const SECTIONS: Section[] = [
  { key: 'chef', label: "Chef·fe d'orchestre", instrument: 'chef', pupitre: 'DIRECTION' },
  { key: 'violon1', label: 'Violons I', instrument: 'violon', pupitre: 'CORDES' },
  { key: 'violon2', label: 'Violons II', instrument: 'violon', pupitre: 'CORDES' },
  { key: 'alto', label: 'Altos', instrument: 'alto', pupitre: 'CORDES' },
  { key: 'violoncelle', label: 'Violoncelles', instrument: 'violoncelle', pupitre: 'CORDES' },
  { key: 'contrebasse', label: 'Contrebasses', instrument: 'contrebasse', pupitre: 'CORDES' },
  { key: 'harpe', label: 'Harpe', instrument: 'harpe', pupitre: 'CORDES' },
  { key: 'piccolo', label: 'Piccolo', instrument: 'piccolo', pupitre: 'BOIS' },
  { key: 'flute', label: 'Flûtes', instrument: 'flute', pupitre: 'BOIS' },
  { key: 'hautbois', label: 'Hautbois', instrument: 'hautbois', pupitre: 'BOIS' },
  { key: 'clarinette', label: 'Clarinettes', instrument: 'clarinette', pupitre: 'BOIS' },
  { key: 'basson', label: 'Bassons', instrument: 'basson', pupitre: 'BOIS' },
  { key: 'saxophone', label: 'Saxophones', instrument: 'saxophone', pupitre: 'BOIS' },
  { key: 'cor', label: 'Cors', instrument: 'cor', pupitre: 'CUIVRES' },
  { key: 'trompette', label: 'Trompettes', instrument: 'trompette', pupitre: 'CUIVRES' },
  { key: 'trombone', label: 'Trombones', instrument: 'trombone', pupitre: 'CUIVRES' },
  { key: 'euphonium', label: 'Euphoniums', instrument: 'euphonium', pupitre: 'CUIVRES' },
  { key: 'tuba', label: 'Tubas', instrument: 'tuba', pupitre: 'CUIVRES' },
  { key: 'timbales', label: 'Timbales', instrument: 'timbales', pupitre: 'PERCUSSIONS' },
  { key: 'percussions', label: 'Percussions', instrument: 'percussions', pupitre: 'PERCUSSIONS' },
  { key: 'piano', label: 'Piano / clavier', instrument: 'piano', pupitre: 'AUTRES' },
  { key: 'choeur', label: 'Chœur', instrument: 'chant', pupitre: 'CHANT' },
];
export const sectionByKey = (k: string | null | undefined) => SECTIONS.find((s) => s.key === k);
export const sectionLabel = (k: string | null | undefined) => sectionByKey(k)?.label ?? k ?? '—';

/** Section correspondant à un instrument et à un numéro de partie (violon 2 → violon2). */
export function sectionFor(instrumentKey: string | null | undefined, partNumber?: number | null): string | null {
  if (!instrumentKey) return null;
  if (instrumentKey === 'violon') return partNumber === 2 ? 'violon2' : 'violon1';
  if (instrumentKey === 'chant') return 'choeur';
  return SECTIONS.some((s) => s.key === instrumentKey) ? instrumentKey : null;
}

/** Sections d'un instrument (un·e violoniste peut être placé·e en violons I ou II). */
export const sectionsForInstrument = (instrumentKey: string) => SECTIONS.filter((s) => s.instrument === instrumentKey);

// ---------- Dispositions (§4.1) ----------
export interface Layout {
  key: string;
  label: string;
  targets: Record<string, number>;
}
export const LAYOUTS: Layout[] = [
  { key: 'QUATUOR', label: 'Quatuor (à cordes)', targets: { violon1: 1, violon2: 1, alto: 1, violoncelle: 1 } },
  { key: 'QUINTET', label: 'Quintet (à vent)', targets: { flute: 1, hautbois: 1, clarinette: 1, cor: 1, basson: 1 } },
  { key: 'VARIABLE', label: 'Ensemble variable (effectifs libres)', targets: {} },
  {
    key: 'HARMONIE',
    label: 'Harmonie',
    targets: { chef: 1, piccolo: 1, flute: 3, hautbois: 2, clarinette: 12, basson: 2, saxophone: 5, cor: 4, trompette: 5, trombone: 4, euphonium: 2, tuba: 2, contrebasse: 1, timbales: 1, percussions: 4 },
  },
  {
    key: 'SYMPHONIQUE',
    label: 'Orchestre symphonique sans chœur',
    targets: { chef: 1, violon1: 16, violon2: 14, alto: 12, violoncelle: 10, contrebasse: 8, harpe: 1, flute: 3, hautbois: 3, clarinette: 3, basson: 3, cor: 4, trompette: 3, trombone: 3, tuba: 1, timbales: 1, percussions: 3 },
  },
  {
    key: 'SYMPHONIQUE_CHOEUR',
    label: 'Orchestre symphonique avec chœur',
    targets: { chef: 1, violon1: 16, violon2: 14, alto: 12, violoncelle: 10, contrebasse: 8, harpe: 1, flute: 3, hautbois: 3, clarinette: 3, basson: 3, cor: 4, trompette: 3, trombone: 3, tuba: 1, timbales: 1, percussions: 3, choeur: 40 },
  },
  { key: 'FANFARE', label: 'Fanfare', targets: { chef: 1, saxophone: 4, trompette: 6, cor: 3, trombone: 4, euphonium: 2, tuba: 2, percussions: 3 } },
];
export const layoutByKey = (k: string | null | undefined) => LAYOUTS.find((l) => l.key === k);
export const layoutLabel = (k: string | null | undefined) => layoutByKey(k)?.label ?? k ?? '—';

/** Effectifs cibles d'une date : plan propre à la date > plan du projet (ensemble variable) > disposition. */
export function resolveTargets(
  project: { defaultLayout: string; targetsJson: string | null },
  date: { layout: string | null; targetsJson: string | null },
): Record<string, number> {
  if (date.targetsJson) return parseJson<Record<string, number>>(date.targetsJson, {});
  const layout = date.layout || project.defaultLayout;
  if (layout === 'VARIABLE') return parseJson<Record<string, number>>(project.targetsJson, {});
  return { ...(layoutByKey(layout)?.targets ?? {}) };
}

// ---------- Types et statuts de dates ----------
export interface DateTypeDef {
  code: string;
  label: string;
  hint: string;
  fields: { key: string; label: string }[]; // champs spécifiques (F-PRJ-10)
}
export const DATE_TYPES: DateTypeDef[] = [
  { code: 'R', label: 'Répétition', hint: "Interne à l'ensemble", fields: [] },
  { code: 'RP', label: 'Répétition publique', hint: 'Ouverte au public, sans billetterie', fields: [] },
  {
    code: 'EAC',
    label: 'Scolaire',
    hint: 'Intervention en établissement',
    fields: [
      { key: 'school', label: 'Établissement' },
      { key: 'level', label: 'Classe ou niveau' },
      { key: 'contact', label: 'Contact référent' },
    ],
  },
  {
    code: 'M',
    label: 'Manif / désob',
    hint: 'Action de rue',
    fields: [
      { key: 'meetingPoint', label: 'Lieu de rendez-vous' },
      { key: 'instructions', label: 'Consignes pratiques' },
    ],
  },
  {
    code: 'T',
    label: 'Tournage',
    hint: 'Captation ou tournage',
    fields: [
      { key: 'production', label: 'Production' },
      { key: 'callTime', label: 'Heure de convocation' },
      { key: 'location', label: 'Lieu de tournage' },
    ],
  },
  { code: 'C', label: 'Concert', hint: 'Programme, régie, plan de scène, invitations', fields: [] },
];
export const dateTypeByCode = (c: string) => DATE_TYPES.find((t) => t.code === c);
export const dateTypeLabel = (c: string) => dateTypeByCode(c)?.label ?? c;

export const STATUSES = [
  { key: 'ETUDE', label: 'À l’étude', css: 'st-etude' },
  { key: 'OPTION', label: 'Option', css: 'st-option' },
  { key: 'VALIDEE', label: 'Validée', css: 'st-validee' },
  { key: 'ANNULEE', label: 'Annulée', css: 'st-annulee' },
] as const;
export const statusLabel = (k: string) => STATUSES.find((s) => s.key === k)?.label ?? k;
export const statusCss = (k: string) => STATUSES.find((s) => s.key === k)?.css ?? '';
/** Un clic sur le statut le fait passer au suivant. */
export function nextStatus(k: string): string {
  const i = STATUSES.findIndex((s) => s.key === k);
  return STATUSES[(i + 1) % STATUSES.length].key;
}

// ---------- Rôles ----------
export const STAFF_ROLES = [
  { key: 'PRODUCTION', label: 'Production-régie', desc: 'Projets et dates, voyages, feuilles de route, lieux et hôtels, plan de scène, quotas d’invitations' },
  { key: 'RECRUTEMENT', label: 'Recrutement', desc: 'Demandes de disponibilité, équipes et affectations, annuaire, vérification du découpage des partitions' },
  { key: 'ADMINISTRATIF', label: 'Administratif', desc: 'Notes de frais et RIB, statut adhérent, archivage des profils, exports comptables' },
  { key: 'ARTISTIQUE', label: 'Artistique', desc: 'Programmes et pièces, partitions (dépôt, répartition, vérification), consignes et annotations communes' },
] as const;
export type StaffRole = (typeof STAFF_ROLES)[number]['key'];
export const staffRoleLabel = (k: string) => STAFF_ROLES.find((r) => r.key === k)?.label ?? k;

export const MUSICIAN_ROLES = [
  { key: 'TUTTISTE', label: 'Tuttiste' },
  { key: 'CHEF_PUPITRE', label: 'Chef·fe de pupitre' },
] as const;
export type MusicianRole = (typeof MUSICIAN_ROLES)[number]['key'];

// ---------- Divers ----------
export const EXPENSE_CATEGORIES = [
  { key: 'TRANSPORT', label: 'Transport' },
  { key: 'REPAS', label: 'Repas' },
  { key: 'HEBERGEMENT', label: 'Hébergement' },
  { key: 'MATERIEL', label: 'Matériel' },
  { key: 'AUTRE', label: 'Autre' },
] as const;
export const expenseCategoryLabel = (k: string) => EXPENSE_CATEGORIES.find((c) => c.key === k)?.label ?? k;

export const EXPENSE_STATUSES = [
  { key: 'BROUILLON', label: 'Brouillon' },
  { key: 'SOUMISE', label: 'Soumise' },
  { key: 'VALIDEE', label: 'Validée' },
  { key: 'REFUSEE', label: 'Refusée' },
  { key: 'REMBOURSEE', label: 'Remboursée' },
] as const;
export const expenseStatusLabel = (k: string) => EXPENSE_STATUSES.find((s) => s.key === k)?.label ?? k;

/** États d'une personne pour une date (F-DIS-04). EN_ATTENTE = demande envoyée sans réponse (compteur « sans réponse »). */
export const PERSON_STATES = {
  AFFECTE: { label: 'Affecté·e', css: 'ps-affecte' },
  DISPONIBLE: { label: 'Disponible', css: 'ps-dispo' },
  A_CONFIRMER: { label: 'À confirmer', css: 'ps-confirmer' },
  EN_ATTENTE: { label: 'Sans réponse', css: 'ps-attente' },
  INDISPONIBLE: { label: 'Indisponible', css: 'ps-indispo' },
  NON_SOLLICITE: { label: 'Non sollicité·e', css: 'ps-non' },
} as const;
export type PersonState = keyof typeof PERSON_STATES;
