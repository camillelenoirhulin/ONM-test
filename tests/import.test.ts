import { describe, expect, it } from 'vitest';
import { analyzeTable, mapHeaders, parsePastedDates, typeCodeFrom } from '@/lib/import';

describe('typeCodeFrom', () => {
  it('reconnaît codes et mots courants', () => {
    expect(typeCodeFrom('C')).toBe('C');
    expect(typeCodeFrom('Concert')).toBe('C');
    expect(typeCodeFrom('répétition')).toBe('R');
    expect(typeCodeFrom('Répétition publique')).toBe('RP');
    expect(typeCodeFrom('scolaire')).toBe('EAC');
    expect(typeCodeFrom('tournage')).toBe('T');
    expect(typeCodeFrom('truc')).toBeNull();
  });
});

describe('parsePastedDates', () => {
  it('ISO avec séparateurs : date ; type ; ville ; lieu', () => {
    const [r] = parsePastedDates('2027-03-12; répétition; Lyon; Studio');
    expect(r).toMatchObject({ date: '2027-03-12', type: 'R', city: 'Lyon', venue: 'Studio', warnings: [] });
  });
  it('JJ/MM/AAAA avec le type en premier mot', () => {
    const [r] = parsePastedDates('12/03/2027 C Paris Salle Pleyel');
    expect(r.date).toBe('2027-03-12');
    expect(r.type).toBe('C');
    expect(r.city).toContain('Paris');
  });
  it('date en toutes lettres, jour de semaine ignoré', () => {
    const [r] = parsePastedDates('samedi 12 mars 2027 – concert – Paris');
    expect(r).toMatchObject({ date: '2027-03-12', type: 'C', city: 'Paris' });
  });
  it('type absent : répétition par défaut, avec avertissement', () => {
    const [r] = parsePastedDates('2027-03-12 Lyon');
    expect(r.type).toBe('R');
    expect(r.city).toBe('Lyon');
    expect(r.warnings.join(' ')).toContain('Type non précisé');
  });
  it('plusieurs lignes, lignes vides ignorées', () => {
    expect(parsePastedDates('2027-03-12 C Paris\n\n2027-03-13 R Lyon')).toHaveLength(2);
  });
  it('ligne sans date ou avec une date impossible : signalée, pas inventée', () => {
    expect(parsePastedDates('Répétition générale')[0]).toMatchObject({ date: '' });
    expect(parsePastedDates('Répétition générale')[0].warnings).toContain('Date introuvable dans cette ligne.');
    expect(parsePastedDates('31/02/2027 C Paris')[0].date).toBe('');
  });
});

describe('mapHeaders', () => {
  it('reconnaît des en-têtes avec accents et casse variable', () => {
    expect(mapHeaders(['Nom', 'PRÉNOM', 'E-mail', 'Téléphone'])).toEqual({ 0: 'lastName', 1: 'firstName', 2: 'email', 3: 'phone' });
  });
});

describe('analyzeTable', () => {
  it('membres : colonnes reconnues, instruments, e-mail invalide signalé', () => {
    const a = analyzeTable('Nom;Prénom;Instrument;Email\nDupont;Anne;Violon;anne@demo.example\nMartin;Paul;Flûte et hautbois;pas-un-mail');
    if ('error' in a) throw new Error(a.error);
    expect(a.kind).toBe('MEMBERS');
    expect(a.members?.[0]).toMatchObject({ firstName: 'Anne', lastName: 'Dupont', instruments: ['violon'], warnings: [] });
    expect(a.members?.[1].instruments.sort()).toEqual(['flute', 'hautbois']);
    expect(a.members?.[1].warnings).toContain('Adresse e-mail invalide.');
  });
  it('« Nom complet » est scindé avec avertissement', () => {
    const a = analyzeTable('Nom complet;Instrument\nAnne Dupont;Violon');
    if ('error' in a) throw new Error(a.error);
    expect(a.members?.[0]).toMatchObject({ firstName: 'Anne', lastName: 'Dupont' });
    expect(a.members?.[0].warnings.join(' ')).toContain('scindé');
  });
  it('dates : type inconnu et date illisible signalés', () => {
    const a = analyzeTable('Date;Type;Ville\n12/03/2027;Concert;Paris\n13/03/2027;truc;Lyon\nnope;R;Nice');
    if ('error' in a) throw new Error(a.error);
    expect(a.kind).toBe('DATES');
    expect(a.dates?.[0]).toMatchObject({ date: '2027-03-12', type: 'C', city: 'Paris', warnings: [] });
    expect(a.dates?.[1].warnings.join(' ')).toContain('non reconnu');
    expect(a.dates?.[2]).toMatchObject({ date: '' });
    expect(a.dates?.[2].warnings).toContain('Date illisible.');
  });
  it('répertoire : durée lue', () => {
    const a = analyzeTable('Titre;Compositeur;Durée\nDanse macabre;Saint-Saëns;8:30');
    if ('error' in a) throw new Error(a.error);
    expect(a.kind).toBe('WORKS');
    expect(a.works?.[0]).toMatchObject({ title: 'Danse macabre', composer: 'Saint-Saëns', durationSec: 510 });
  });
  it('erreurs : un seul rang, contenu non reconnu', () => {
    expect('error' in analyzeTable('Nom;Prénom')).toBe(true);
    const unknown = analyzeTable('foo;bar\n1;2');
    expect('error' in unknown && unknown.error).toContain('non reconnu');
  });
});
