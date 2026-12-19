import { describe, expect, it } from 'vitest';
import { parsePageHeader, parseScoreFilename, titleSimilarity } from '@/lib/nomenclature';

describe('parseScoreFilename', () => {
  it('« 03 - Danse macabre - Violon 2.pdf »', () => {
    const r = parseScoreFilename('03 - Danse macabre - Violon 2.pdf');
    expect(r).toMatchObject({ kind: 'PART', pieceNumber: 3, title: 'Danse macabre', instrumentKey: 'violon', partNumber: 2, sectionKey: 'violon2', pupitre: 'CORDES', personHint: null });
    expect(r.confidence).toBeGreaterThan(0.8);
  });

  it('underscores et numéro collé à l’instrument : « 03_Danse_Macabre_Flute1.pdf »', () => {
    const r = parseScoreFilename('03_Danse_Macabre_Flute1.pdf');
    expect(r).toMatchObject({ kind: 'PART', pieceNumber: 3, title: 'Danse Macabre', instrumentKey: 'flute', partNumber: 1, sectionKey: 'flute' });
  });

  it('transposition et prénom : « Danse macabre - Trompette en Sib 1 - Jean.pdf »', () => {
    const r = parseScoreFilename('Danse macabre - Trompette en Sib 1 - Jean.pdf');
    expect(r).toMatchObject({ kind: 'PART', pieceNumber: null, title: 'Danse macabre', instrumentKey: 'trompette', partNumber: 1, personHint: 'Jean' });
    expect(r.partLabel).toContain('Jean');
  });

  it('tirets sans espaces : « 05-Ouverture-Cor 3.pdf »', () => {
    expect(parseScoreFilename('05-Ouverture-Cor 3.pdf')).toMatchObject({ pieceNumber: 5, title: 'Ouverture', instrumentKey: 'cor', partNumber: 3 });
  });

  it('chiffres romains : « Violon II »', () => {
    expect(parseScoreFilename('Danse macabre - Violon II.pdf')).toMatchObject({ instrumentKey: 'violon', partNumber: 2, sectionKey: 'violon2' });
  });

  it('conducteur', () => {
    const r = parseScoreFilename('Danse macabre - Conducteur.pdf');
    expect(r).toMatchObject({ kind: 'CONDUCTOR', title: 'Danse macabre', pupitre: 'DIRECTION', instrumentKey: null });
  });

  it('PDF complet', () => {
    expect(parseScoreFilename('Danse macabre - COMPLET.pdf')).toMatchObject({ kind: 'FULL', title: 'Danse macabre' });
  });

  it('un titre qui contient « score » reste une partie', () => {
    expect(parseScoreFilename('Film score suite - Violon 1.pdf')).toMatchObject({ kind: 'PART', title: 'Film score suite', instrumentKey: 'violon', partNumber: 1 });
  });

  it('nom inexploitable : rien d’inventé, confiance faible', () => {
    const r = parseScoreFilename('notes.pdf');
    expect(r.instrumentKey).toBeNull();
    expect(r.confidence).toBeLessThan(0.3);
  });
});

describe('titleSimilarity', () => {
  it('insensible à la casse, aux accents et à la ponctuation', () => {
    expect(titleSimilarity('Danse macabre', 'DANSE  Macabre !')).toBe(1);
    expect(titleSimilarity('Pièce du bis', 'piece du bis')).toBe(1);
  });
  it('un titre complété par un opus reste au-dessus du seuil de rattachement (0,75)', () => {
    expect(titleSimilarity('Danse macabre', 'Danse macabre op 40')).toBeGreaterThanOrEqual(0.75);
  });
  it('titres différents ou vides', () => {
    expect(titleSimilarity('Pavane', 'Danse macabre')).toBe(0);
    expect(titleSimilarity('', 'x')).toBe(0);
    expect(titleSimilarity(null, 'x')).toBe(0);
  });
});

describe('parsePageHeader', () => {
  it('reconnaît instrument et numéro', () => {
    expect(parsePageHeader('VIOLON II\nDanse macabre')).toMatchObject({ instrumentKey: 'violon', partNumber: 2, conductor: false });
    expect(parsePageHeader('Flûte 1')).toMatchObject({ instrumentKey: 'flute', partNumber: 1 });
  });
  it('reconnaît le conducteur', () => {
    expect(parsePageHeader('Partition générale - Danse macabre').conductor).toBe(true);
  });
  it('page sans en-tête', () => {
    expect(parsePageHeader('')).toEqual({ instrumentKey: null, partNumber: null, conductor: false });
  });
});
