import { describe, expect, it } from 'vitest';
import { cleanRoadmapContent, cleanSections } from '@/lib/roadmap-clean';
import { forMusician, parseRoadmap, prefillRoadmap, type RoadmapContent } from '@/lib/roadmap';
import type { Project, ProjectDate } from '@prisma/client';

describe('cleanRoadmapContent (JSON reçu du navigateur)', () => {
  it('rogne les textes, ne garde que les liens http(s) et les énumérations connues', () => {
    const c = cleanRoadmapContent({
      general: { artist: '  Orchestre  ', logoUrl: 'javascript:alert(1)' },
      travel: [{ name: 'A', direction: 'RETOUR', mode: 'HELICO', from: 'Paris', ticketUrl: 'https://billets.example/t' }, { name: 'B', from: 'Lyon', ticketUrl: 'data:text/html,x' }],
      hotel: { mapUrl: 'ftp://x.example' },
    });
    expect(c.general?.artist).toBe('Orchestre');
    expect(c.general?.logoUrl).toBeUndefined();
    expect(c.travel?.[0]).toMatchObject({ direction: 'RETOUR', mode: 'AUTRE', ticketUrl: 'https://billets.example/t' });
    expect(c.travel?.[1].ticketUrl).toBeUndefined();
    expect(c.travel?.[1].direction).toBe('ALLER');
    expect(c.hotel?.mapUrl).toBeUndefined();
  });

  it('planning : heures valides normalisées, lignes incomplètes retirées', () => {
    const c = cleanRoadmapContent({
      planning: [{ time: '9:30', event: 'Arrivée', type: 'ARRIVEE', key: true }, { time: '25:00', event: 'impossible' }, { time: '10:00', event: '' }, { time: '12:15', event: 'Repas', type: 'INCONNU' }],
    });
    expect(c.planning).toEqual([
      { time: '09:30', event: 'Arrivée', type: 'ARRIVEE', key: true },
      { time: '12:15', event: 'Repas', type: 'AUTRE', key: false },
    ]);
  });

  it('contacts vides retirés', () => {
    expect(cleanRoadmapContent({ contacts: [{ role: '', name: '' }, { role: 'Régie', name: 'Pat', phone: ' 06 ' }] }).contacts).toEqual([{ role: 'Régie', name: 'Pat', phone: '06', email: undefined }]);
  });

  it('entrées absurdes : jamais d’exception, listes plafonnées', () => {
    for (const bad of [null, undefined, 'x', 42, [], { travel: 'oops', planning: { a: 1 } }]) expect(() => cleanRoadmapContent(bad)).not.toThrow();
    const many = cleanRoadmapContent({ travel: Array.from({ length: 200 }, () => ({ name: 'A', from: 'X' })) });
    expect(many.travel?.length).toBeLessThanOrEqual(60);
  });

  it('cleanSections ne garde que les rubriques connues, sans doublon', () => {
    expect(cleanSections(['general', 'nope', 'general', 'notes', 42])).toEqual(['general', 'notes']);
  });
});

describe('forMusician (ce que voit une personne)', () => {
  const content: RoadmapContent = {
    travel: [
      { personId: 'p1', name: 'A', direction: 'ALLER', mode: 'TRAIN' },
      { personId: 'p2', name: 'B', direction: 'ALLER', mode: 'TRAIN' },
      { name: 'Tous', direction: 'RETOUR', mode: 'AUTRE' },
    ],
    notes: { public: 'à tous', staff: 'confidentiel' },
  };
  it('garde son trajet et les trajets collectifs, jamais ceux des autres', () => {
    expect(forMusician(content, 'p1').travel?.map((t) => t.name)).toEqual(['A', 'Tous']);
  });
  it('retire les notes du staff', () => {
    expect(forMusician(content, 'p1').notes).toEqual({ public: 'à tous' });
  });
});

describe('parseRoadmap / prefillRoadmap', () => {
  it('feuille absente : rien', () => {
    expect(parseRoadmap(null)).toEqual({ sections: [], content: {} });
  });
  it('JSON corrompu : contenu vide plutôt qu’une erreur', () => {
    expect(parseRoadmap({ sections: 'general,notes', contentJson: '{pas du json' })).toEqual({ sections: ['general', 'notes'], content: {} });
  });
  it('pré-remplissage depuis la date', () => {
    const date = { type: 'C', startTime: '20:30', venue: 'Salle des fêtes', city: 'Lyon' } as ProjectDate;
    const r = prefillRoadmap(date, { name: 'Printemps' } as Project);
    expect(r.sections).toEqual(['general', 'planning', 'venue']);
    expect(r.content.general).toEqual({ artist: 'Printemps', nature: 'Concert' });
    expect(r.content.planning?.[0]).toMatchObject({ time: '20:30', key: true });
    expect(r.content.venue?.name).toBe('Salle des fêtes — Lyon');
  });
});
