import { describe, expect, it } from 'vitest';
import { centsToEur, eurToCents, extractDay, fmtDuration, normalizeText, parseDay, parseDuration, safeFilename } from '@/lib/utils';
import { safeBack } from '@/lib/safe';

describe('dates', () => {
  it('parseDay accepte plusieurs formats et stocke à midi UTC', () => {
    expect(parseDay('2027-03-12')?.toISOString()).toBe('2027-03-12T12:00:00.000Z');
    expect(parseDay('12/03/2027')?.toISOString()).toBe('2027-03-12T12:00:00.000Z');
    expect(parseDay('12.03.27')?.toISOString()).toBe('2027-03-12T12:00:00.000Z');
    expect(parseDay('samedi 12 mars 2027')?.toISOString()).toBe('2027-03-12T12:00:00.000Z');
    expect(parseDay('1er janvier 2027')?.toISOString()).toBe('2027-01-01T12:00:00.000Z');
  });
  it('rejette les dates impossibles', () => {
    expect(parseDay('31/02/2027')).toBeNull();
    expect(parseDay('2027-13-01')).toBeNull();
    expect(parseDay('hier')).toBeNull();
    expect(parseDay('')).toBeNull();
  });
  it('extractDay retrouve la date dans une ligne et rend le reste', () => {
    const found = extractDay('concert le 12/03/2027 à Paris');
    expect(found?.date.toISOString()).toBe('2027-03-12T12:00:00.000Z');
    expect(found?.rest.replace(/\s+/g, ' ')).toBe('concert le à Paris');
    expect(extractDay('rien ici')).toBeNull();
  });
});

describe('durées et montants', () => {
  it('parseDuration', () => {
    expect(parseDuration('7:30')).toBe(450);
    expect(parseDuration('7')).toBe(420);
    expect(parseDuration('450 s')).toBe(450);
    expect(parseDuration('abc')).toBeNull();
  });
  it('fmtDuration', () => {
    expect(fmtDuration(450)).toBe('7:30');
    expect(fmtDuration(3720)).toBe('1 h 02 min');
    expect(fmtDuration(null)).toBe('—');
  });
  it('eurToCents', () => {
    expect(eurToCents('24,50')).toBe(2450);
    expect(eurToCents('12.5')).toBe(1250);
    expect(eurToCents('1 234,56 €')).toBe(123456);
    expect(eurToCents('0')).toBeNull();
    expect(eurToCents('-3')).toBeNull();
    expect(eurToCents('abc')).toBeNull();
    expect(eurToCents('1,234')).toBeNull();
  });
  it('centsToEur', () => {
    expect(centsToEur(2450).replace(/\s/g, ' ')).toContain('24,50');
  });
});

describe('texte et chemins', () => {
  it('normalizeText', () => {
    expect(normalizeText('  Flûte à bec — N°2 ')).toBe('flute a bec n 2');
    expect(normalizeText('Cœur')).toBe('coeur');
  });
  it('safeFilename retire séparateurs de chemin et caractères de contrôle', () => {
    expect(safeFilename('../../etc/passwd')).not.toContain('/');
    expect(safeFilename('Frais été.pdf')).toBe('Frais été.pdf');
    expect(safeFilename('')).toBe('fichier');
  });
  it('safeBack refuse les redirections hors du site', () => {
    expect(safeBack('/staff/frais?status=SOUMISE', '/staff')).toBe('/staff/frais?status=SOUMISE');
    expect(safeBack('//evil.example', '/staff')).toBe('/staff');
    expect(safeBack('https://evil.example', '/staff')).toBe('/staff');
    expect(safeBack('/\\evil.example', '/staff')).toBe('/staff');
    expect(safeBack('/api/tick', '/staff')).toBe('/staff');
    expect(safeBack(null, '/staff')).toBe('/staff');
  });
});
