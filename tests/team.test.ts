import { describe, expect, it, vi } from 'vitest';
vi.mock('@/lib/db', () => ({ db: {} }));
import { canPlaySection, computeFill, nextSeat, personState, sectionFill } from '@/lib/team';

describe('personState', () => {
  it('affecté·e prime sur tout', () => {
    expect(personState({ id: 'a' }, { answer: 'INDISPONIBLE' })).toBe('AFFECTE');
  });
  it('sans demande : non sollicité·e', () => {
    expect(personState(null, null)).toBe('NON_SOLLICITE');
  });
  it('demande sans réponse : en attente', () => {
    expect(personState(null, { answer: null })).toBe('EN_ATTENTE');
  });
  it('réponses', () => {
    expect(personState(null, { answer: 'DISPONIBLE' })).toBe('DISPONIBLE');
    expect(personState(null, { answer: 'INDISPONIBLE' })).toBe('INDISPONIBLE');
    expect(personState(null, { answer: 'A_CONFIRMER' })).toBe('A_CONFIRMER');
  });
});

describe('sectionFill', () => {
  it('complet, partiel, vide, sans cible', () => {
    expect(sectionFill(3, 3)).toBe('COMPLET');
    expect(sectionFill(3, 5)).toBe('COMPLET');
    expect(sectionFill(3, 2)).toBe('PARTIEL');
    expect(sectionFill(3, 0)).toBe('VIDE');
    expect(sectionFill(0, 0)).toBe('SANS_CIBLE');
  });
});

describe('computeFill (chaises à combler)', () => {
  const project = { defaultLayout: 'QUATUOR', targetsJson: null };
  const date = { layout: null, targetsJson: null };

  it('quatuor : 4 chaises cibles', () => {
    const f = computeFill(project, date, []);
    expect(f.targetTotal).toBe(4);
    expect(f.missing).toBe(4);
  });
  it('une absence déclarée libère la chaise, un retard non', () => {
    const f = computeFill(project, date, [
      { sectionKey: 'violon1', absence: 'ABSENT' },
      { sectionKey: 'violon2', absence: 'RETARD' },
      { sectionKey: 'alto', absence: null },
    ]);
    expect(f.assigned).toEqual({ violon2: 1, alto: 1 });
    expect(f.missing).toBe(2); // violon1 (absent) et violoncelle (personne)
  });
  it('les effectifs de la date priment sur la disposition du projet', () => {
    const f = computeFill(project, { layout: null, targetsJson: '{"flute":2}' }, [{ sectionKey: 'flute', absence: null }]);
    expect(f.targets).toEqual({ flute: 2 });
    expect(f.missing).toBe(1);
  });
  it('ensemble variable : effectifs du projet', () => {
    const f = computeFill({ defaultLayout: 'VARIABLE', targetsJson: '{"cor":3}' }, date, []);
    expect(f.targetTotal).toBe(3);
  });
  it('un surplus ne compense pas une autre section', () => {
    const f = computeFill(project, date, [
      { sectionKey: 'violon1', absence: null },
      { sectionKey: 'violon1', absence: null },
    ]);
    expect(f.missing).toBe(3);
  });
});

describe('nextSeat', () => {
  it('« solo » pour une section à un seul pupitre', () => {
    expect(nextSeat([], 1)).toBe('solo');
  });
  it('plus petit numéro libre', () => {
    expect(nextSeat([], 3)).toBe('1');
    expect(nextSeat(['1', '2'], 3)).toBe('3');
    expect(nextSeat(['1', '3'], 3)).toBe('2');
    expect(nextSeat([null, '1'], 3)).toBe('2');
  });
});

describe('canPlaySection', () => {
  it('instrument principal ou liste d’instruments', () => {
    expect(canPlaySection({ instruments: 'violon,alto', mainInstrument: 'violon' }, 'alto')).toBe(true);
    expect(canPlaySection({ instruments: '', mainInstrument: 'flute' }, 'flute')).toBe(true);
    expect(canPlaySection({ instruments: 'violon', mainInstrument: null }, 'cor')).toBe(false);
  });
});
