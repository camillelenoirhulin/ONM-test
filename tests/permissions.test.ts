import { describe, expect, it } from 'vitest';
import { actorOf, allCapabilities, can, type Actor, type Capability } from '@/lib/permissions';

const base = { isAdmin: false, isStaff: false, staffRoles: '', isMusician: false, musicianRole: 'TUTTISTE' };
const A: Record<string, Actor> = {
  admin: actorOf({ ...base, isAdmin: true }),
  production: actorOf({ ...base, isStaff: true, staffRoles: 'PRODUCTION' }),
  recrutement: actorOf({ ...base, isStaff: true, staffRoles: 'RECRUTEMENT' }),
  administratif: actorOf({ ...base, isStaff: true, staffRoles: 'ADMINISTRATIF' }),
  artistique: actorOf({ ...base, isStaff: true, staffRoles: 'ARTISTIQUE' }),
  staffSansRole: actorOf({ ...base, isStaff: true }),
  tuttiste: actorOf({ ...base, isMusician: true }),
  chef: actorOf({ ...base, isMusician: true, musicianRole: 'CHEF_PUPITRE' }),
  // une seule identité cumule les rôles (F-MEM-04)
  prodMusicien: actorOf({ ...base, isStaff: true, staffRoles: 'PRODUCTION', isMusician: true }),
};

/** Qui a le droit, capacité par capacité (matrice du cahier des charges, §3). */
const ALLOWED: Record<Capability, string[]> = {
  'settings.manage': ['admin'],
  'roles.assign': ['admin'],
  'audit.view': ['admin'],
  'export.full': ['admin'],
  'projects.write': ['admin', 'production', 'prodMusicien'],
  'projects.viewAll': ['admin', 'production', 'recrutement', 'administratif', 'artistique', 'staffSansRole', 'prodMusicien'],
  'availability.manage': ['admin', 'recrutement'],
  'availability.respond': Object.keys(A),
  'service.view': ['admin', 'production', 'recrutement', 'administratif', 'artistique', 'staffSansRole', 'prodMusicien'],
  'chairs.view': ['admin', 'production', 'recrutement', 'administratif', 'artistique', 'staffSansRole', 'prodMusicien'],
  'directory.view': ['admin', 'production', 'recrutement', 'administratif', 'artistique', 'staffSansRole', 'prodMusicien'],
  'directory.export': ['admin', 'recrutement'],
  'group.list': ['admin', 'production', 'recrutement', 'administratif', 'artistique', 'staffSansRole', 'prodMusicien', 'chef'],
  'members.write': ['admin', 'recrutement'],
  'link.manage': ['admin', 'recrutement'],
  'membership.edit': ['admin', 'administratif'],
  'programs.write': ['admin', 'artistique'],
  'programs.read': Object.keys(A),
  'scores.manage': ['admin', 'recrutement', 'artistique'],
  'scores.viewAll': ['admin', 'production', 'recrutement', 'administratif', 'artistique', 'staffSansRole', 'prodMusicien'],
  'scores.viewSection': ['chef'],
  'scores.viewAssigned': ['tuttiste', 'chef', 'prodMusicien'],
  'annotations.common': ['admin', 'artistique', 'chef'],
  'roadmap.write': ['admin', 'production', 'prodMusicien'],
  'roadmap.receive': Object.keys(A),
  'stage.write': ['admin', 'production', 'prodMusicien'],
  'stage.read': Object.keys(A),
  'invites.setQuota': ['admin', 'production', 'prodMusicien'],
  'invites.invite': Object.keys(A),
  'announcements.write': ['admin', 'production', 'artistique', 'prodMusicien'],
  'announcements.read': Object.keys(A),
  'chat.use': Object.keys(A),
  'expenses.submit': Object.keys(A),
  'expenses.manage': ['admin', 'administratif'],
  'archive.request': Object.keys(A),
  'archive.view': ['admin', 'administratif'],
  'import.members': ['admin', 'recrutement'],
  'import.dates': ['admin', 'production', 'prodMusicien'],
  'import.works': ['admin', 'artistique'],
};

describe('matrice des droits', () => {
  it('couvre toutes les capacités déclarées (aucune capacité oubliée dans le test)', () => {
    expect(Object.keys(ALLOWED).sort()).toEqual([...allCapabilities()].sort());
  });

  for (const cap of Object.keys(ALLOWED) as Capability[]) {
    it(`${cap}`, () => {
      for (const [name, actor] of Object.entries(A)) {
        expect(can(actor, cap), `${name} → ${cap}`).toBe(ALLOWED[cap].includes(name));
      }
    });
  }
});

describe('actorOf', () => {
  it("un administrateur est aussi du staff", () => {
    expect(actorOf({ ...base, isAdmin: true }).isStaff).toBe(true);
  });
  it('lit les rôles staff séparés par des virgules, espaces tolérés', () => {
    expect(actorOf({ ...base, isStaff: true, staffRoles: 'PRODUCTION, RECRUTEMENT' }).staffRoles).toEqual(['PRODUCTION', 'RECRUTEMENT']);
  });
  it("un rôle staff n'a d'effet que si la personne est staff", () => {
    const a = actorOf({ ...base, isStaff: false, staffRoles: 'ADMINISTRATIF' });
    expect(can(a, 'expenses.manage')).toBe(false);
  });
  it('un rôle musicien inconnu retombe sur tuttiste', () => {
    expect(actorOf({ ...base, isMusician: true, musicianRole: 'N_IMPORTE_QUOI' }).musicianRole).toBe('TUTTISTE');
  });
});
