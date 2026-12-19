import { describe, expect, it, vi } from 'vitest';
vi.mock('@/lib/db', () => ({ db: {} }));
import { sign } from '@/lib/crypto';
import { buildSplitPlan, nameMatches, proposeAssignments, signedScoreUrl, verifyScoreSignature, type ProposalFile, type ProposalPerson } from '@/lib/scores';

const person = (id: string, first: string, instruments: string, o: Partial<ProposalPerson> = {}): ProposalPerson => ({
  id, firstName: first, lastName: 'Test', usualName: null, instruments, mainInstrument: instruments.split(',')[0], sectionKey: null, seat: null, ...o,
});
const file = (id: string, instrumentKey: string | null, partNumber: number | null, o: Partial<ProposalFile> = {}): ProposalFile => ({
  id, pieceId: 'P', kind: 'PART', instrumentKey, partNumber, personHint: null,
  sectionKey: instrumentKey === 'violon' ? (partNumber === 2 ? 'violon2' : 'violon1') : instrumentKey, ...o,
});
const pairs = (r: { fileId: string; personId: string }[]) => r.map((x) => `${x.personId}→${x.fileId}`);

describe('buildSplitPlan (découpage d’un PDF complet)', () => {
  it('une partie court jusqu’à la page précédant l’en-tête suivant', () => {
    const plan = buildSplitPlan(['VIOLON I', '', '', 'VIOLON II', '', 'ALTO', 'Partition générale'], 7);
    expect(plan.map((p) => [p.label, p.from, p.to])).toEqual([['Violon 1', 1, 3], ['Violon 2', 4, 5], ['Alto', 6, 6], ['Conducteur', 7, 7]]);
    expect(plan[0]).toMatchObject({ kind: 'PART', instrumentKey: 'violon', sectionKey: 'violon1', pupitre: 'CORDES' });
    expect(plan[1].sectionKey).toBe('violon2');
    expect(plan[3]).toMatchObject({ kind: 'CONDUCTOR', pupitre: 'DIRECTION', instrumentKey: null });
  });
  it('pages d’ouverture sans en-tête : « À identifier », à corriger à la main', () => {
    const plan = buildSplitPlan(['', 'FLÛTE 1'], 2);
    expect(plan.map((p) => p.label)).toEqual(['À identifier', 'Flûte 1']);
    expect(plan[0].instrumentKey).toBeNull();
  });
  it('les pages sans texte (scan) prolongent la dernière partie jusqu’à la fin du PDF', () => {
    const plan = buildSplitPlan(['VIOLON I'], 4);
    expect(plan).toHaveLength(1);
    expect([plan[0].from, plan[0].to]).toEqual([1, 4]);
  });
  it('les pages sont toutes couvertes, sans trou ni chevauchement', () => {
    const plan = buildSplitPlan(['HAUTBOIS 1', '', 'HAUTBOIS 2', 'CLARINETTE 1', '', '', 'BASSON'], 7);
    let next = 1;
    for (const p of plan) {
      expect(p.from).toBe(next);
      next = p.to + 1;
    }
    expect(next).toBe(8);
  });
});

describe('nameMatches', () => {
  const jean = { firstName: 'Jean', lastName: 'Dupont', usualName: null };
  it('prénom, nom, nom complet dans les deux ordres', () => {
    for (const h of ['jean', 'Dupont', 'Jean Dupont', 'dupont jean']) expect(nameMatches(jean, h), h).toBe(true);
  });
  it('autre personne ou vide', () => {
    expect(nameMatches(jean, 'Marie')).toBe(false);
    expect(nameMatches(jean, 'Jean Martin')).toBe(false);
    expect(nameMatches(jean, '')).toBe(false);
  });
  it('prénom d’usage et accents', () => {
    expect(nameMatches({ firstName: 'Éloïse', lastName: 'Roy', usualName: 'Lou' }, 'lou')).toBe(true);
    expect(nameMatches({ firstName: 'Éloïse', lastName: 'Roy', usualName: null }, 'eloise')).toBe(true);
  });
});

describe('proposeAssignments (« qui lit quoi »)', () => {
  it('violons I et II : d’après la section de l’affectation', () => {
    const people = [person('anne', 'Anne', 'violon', { sectionKey: 'violon2' }), person('bob', 'Bob', 'violon', { sectionKey: 'violon1' })];
    const files = [file('v1', 'violon', 1), file('v2', 'violon', 2)];
    expect(pairs(proposeAssignments(people, files, new Set()))).toEqual(['anne→v2', 'bob→v1']);
  });
  it('vents : d’après la place (flûte 1, 2…) ', () => {
    const people = [person('chloe', 'Chloé', 'flute', { seat: '1' }), person('dan', 'Dan', 'flute', { seat: '2' })];
    const files = [file('f1', 'flute', 1), file('f2', 'flute', 2)];
    expect(pairs(proposeAssignments(people, files, new Set()))).toEqual(['chloe→f1', 'dan→f2']);
  });
  it('conducteur : pour le chef seulement', () => {
    const people = [person('chef', 'Chef', 'chef'), person('anne', 'Anne', 'violon')];
    const files = [file('c', null, null, { kind: 'CONDUCTOR' })];
    expect(pairs(proposeAssignments(people, files, new Set()))).toEqual(['chef→c']);
  });
  it('partie nominative : à la personne nommée, pas aux autres', () => {
    const people = [person('jean', 'Jean', 'flute'), person('marie', 'Marie', 'flute')];
    const files = [file('n', 'flute', 1, { personHint: 'Jean' }), file('g', 'flute', 1)];
    expect(pairs(proposeAssignments(people, files, new Set()))).toEqual(['jean→n', 'marie→g']);
  });
  it('ne repropose pas ce qui existe déjà', () => {
    const people = [person('anne', 'Anne', 'violon', { sectionKey: 'violon2' })];
    expect(proposeAssignments(people, [file('v2', 'violon', 2)], new Set(['v2:anne']))).toEqual([]);
  });
  it('personne ne joue de l’instrument : aucune proposition', () => {
    expect(proposeAssignments([person('tom', 'Tom', 'tuba')], [file('v1', 'violon', 1)], new Set())).toEqual([]);
  });
});

describe('URL signées des partitions', () => {
  const parse = (url: string) => {
    const u = new URL(url, 'http://localhost');
    return { p: u.searchParams.get('p')!, e: u.searchParams.get('e')!, s: u.searchParams.get('s')! };
  };
  it('valide pour la bonne personne et le bon fichier', () => {
    const { p, e, s } = parse(signedScoreUrl('file1', 'person1'));
    expect(verifyScoreSignature('file1', p, e, s)).toBe(true);
  });
  it('refuse un autre fichier, une autre personne, une signature altérée', () => {
    const { p, e, s } = parse(signedScoreUrl('file1', 'person1'));
    expect(verifyScoreSignature('file2', p, e, s)).toBe(false);
    expect(verifyScoreSignature('file1', 'person2', e, s)).toBe(false);
    expect(verifyScoreSignature('file1', p, e, s.slice(0, -2) + 'xx')).toBe(false);
    expect(verifyScoreSignature('file1', p, e, '')).toBe(false);
  });
  it('refuse une échéance prolongée à la main', () => {
    const { p, e, s } = parse(signedScoreUrl('file1', 'person1'));
    expect(verifyScoreSignature('file1', p, String(Number(e) + 3600), s)).toBe(false);
  });
  it('refuse une URL expirée même correctement signée', () => {
    const past = Math.floor(Date.now() / 1000) - 10;
    expect(verifyScoreSignature('file1', 'person1', String(past), sign(`score:file1:person1:${past}`))).toBe(false);
  });
  it('dure une heure', () => {
    const { e } = parse(signedScoreUrl('file1', 'person1'));
    const left = Number(e) - Math.floor(Date.now() / 1000);
    expect(left).toBeGreaterThan(3590);
    expect(left).toBeLessThanOrEqual(3600);
  });
});
