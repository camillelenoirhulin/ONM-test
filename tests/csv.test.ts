import { describe, expect, it } from 'vitest';
import { detectDelimiter, parseCsv, toCsv } from '@/lib/csv';

describe('parseCsv', () => {
  it('lit un CSV à point-virgule', () => {
    expect(parseCsv('a;b\n1;2')).toEqual([['a', 'b'], ['1', '2']]);
  });
  it('détecte la virgule, la tabulation et la barre verticale', () => {
    expect(detectDelimiter('a,b,c')).toBe(',');
    expect(detectDelimiter('a\tb\tc')).toBe('\t');
    expect(detectDelimiter('a|b|c')).toBe('|');
  });
  it('ignore le BOM d’Excel et accepte CRLF', () => {
    expect(parseCsv('\uFEFFnom,prenom\r\nDupont,Anne\r\n')).toEqual([['nom', 'prenom'], ['Dupont', 'Anne']]);
  });
  it('gère guillemets, séparateur et guillemets doublés dans un champ', () => {
    expect(parseCsv('a;b\n"x;y";"dit ""bonjour"""')).toEqual([['a', 'b'], ['x;y', 'dit "bonjour"']]);
  });
  it('gère un saut de ligne dans un champ entre guillemets', () => {
    expect(parseCsv('a;b\n"ligne 1\nligne 2";z')).toEqual([['a', 'b'], ['ligne 1\nligne 2', 'z']]);
  });
  it('saute les lignes vides', () => {
    expect(parseCsv('a;b\n\n1;2\n;\n')).toEqual([['a', 'b'], ['1', '2']]);
  });
});

describe('toCsv', () => {
  it('BOM, CRLF et séparateur « ; » (ouvrable dans Excel en français)', () => {
    const s = toCsv([['a', 'b'], ['1', '2']]);
    expect(s.startsWith('\uFEFF')).toBe(true);
    expect(s).toBe('\uFEFFa;b\r\n1;2\r\n');
  });
  it('formate nombres, booléens, dates et vides', () => {
    expect(toCsv([['x', 1.5, null, true, new Date('2027-03-12T12:00:00Z')]])).toBe('\uFEFFx;1,5;;oui;2027-03-12\r\n');
  });
  it('met entre guillemets ce qui contient « ; », des guillemets ou un saut de ligne', () => {
    expect(toCsv([['a;b', 'c"d', 'e\nf']])).toBe('\uFEFF"a;b";"c""d";"e\nf"\r\n');
  });
  it('neutralise l’injection de formules (=, +, -, @)', () => {
    const s = toCsv([['=SUM(A1)', '+1', '-1', '@x', 'ok']]);
    expect(s).toBe("\uFEFF'=SUM(A1);'+1;'-1;'@x;ok\r\n");
  });
  it('un nombre négatif reste un nombre', () => {
    expect(toCsv([[-5]])).toBe('\uFEFF-5\r\n');
  });
  it('aller-retour avec parseCsv', () => {
    const rows = [['Nom', 'Prénom', 'Note'], ['Dupont', 'Anne', 'a;b'], ['Martin', 'Paul', 'dit "oui"']];
    expect(parseCsv(toCsv(rows))).toEqual(rows);
  });
});
