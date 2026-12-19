// Matrice de droits du cahier des charges (§3). Un seul endroit, testé (tests/permissions.test.ts).
// Les droits « sur ses propres données » (ses projets, son pupitre, ses partitions) sont des
// contrôles de données, appliqués dans les requêtes ; ici on ne décide que de l'accès à une fonction.
import type { MusicianRole, StaffRole } from './catalog';

export interface Actor {
  isAdmin: boolean;
  isStaff: boolean;
  staffRoles: StaffRole[];
  isMusician: boolean;
  musicianRole: MusicianRole;
}

export type Capability =
  | 'settings.manage' // paramètres globaux
  | 'roles.assign' // attribution et retrait des rôles
  | 'audit.view'
  | 'export.full'
  | 'projects.write' // créer, modifier, changer le statut
  | 'projects.viewAll'
  | 'availability.manage' // demandes, équipes, affectations
  | 'availability.respond'
  | 'service.view' // tableau de service
  | 'chairs.view' // chaises à combler
  | 'directory.view'
  | 'directory.export'
  | 'group.list' // liste de son groupe d'instruments
  | 'members.write' // créer / modifier un profil
  | 'link.manage' // envoyer, régénérer, désactiver le lien personnel
  | 'membership.edit' // statut adhérent
  | 'programs.write'
  | 'programs.read'
  | 'scores.manage' // dépôt, répartition, vérification
  | 'scores.viewAll'
  | 'scores.viewSection'
  | 'scores.viewAssigned'
  | 'annotations.common'
  | 'roadmap.write'
  | 'roadmap.receive'
  | 'stage.write'
  | 'stage.read'
  | 'invites.setQuota'
  | 'invites.invite'
  | 'announcements.write'
  | 'announcements.read'
  | 'chat.use'
  | 'expenses.submit'
  | 'expenses.manage' // valider, exporter
  | 'archive.request'
  | 'archive.view'
  | 'import.members'
  | 'import.dates'
  | 'import.works';

const hasStaff = (a: Actor, ...roles: StaffRole[]) => a.isStaff && roles.some((r) => a.staffRoles.includes(r));
const isStaffAny = (a: Actor) => a.isAdmin || a.isStaff;
const isChef = (a: Actor) => a.isMusician && a.musicianRole === 'CHEF_PUPITRE';

const RULES: Record<Capability, (a: Actor) => boolean> = {
  'settings.manage': (a) => a.isAdmin,
  'roles.assign': (a) => a.isAdmin,
  'audit.view': (a) => a.isAdmin,
  'export.full': (a) => a.isAdmin,

  'projects.write': (a) => a.isAdmin || hasStaff(a, 'PRODUCTION'),
  'projects.viewAll': isStaffAny,

  'availability.manage': (a) => a.isAdmin || hasStaff(a, 'RECRUTEMENT'),
  'availability.respond': () => true,
  'service.view': isStaffAny,
  'chairs.view': isStaffAny, // lecture pour tout le staff ; les actions passent par availability.manage

  'directory.view': isStaffAny,
  'directory.export': (a) => a.isAdmin || hasStaff(a, 'RECRUTEMENT'),
  'group.list': (a) => isStaffAny(a) || isChef(a),
  'members.write': (a) => a.isAdmin || hasStaff(a, 'RECRUTEMENT'),
  'link.manage': (a) => a.isAdmin || hasStaff(a, 'RECRUTEMENT'),
  'membership.edit': (a) => a.isAdmin || hasStaff(a, 'ADMINISTRATIF'),

  'programs.write': (a) => a.isAdmin || hasStaff(a, 'ARTISTIQUE'),
  'programs.read': () => true,
  'scores.manage': (a) => a.isAdmin || hasStaff(a, 'ARTISTIQUE', 'RECRUTEMENT'),
  'scores.viewAll': isStaffAny,
  'scores.viewSection': isChef,
  'scores.viewAssigned': (a) => a.isMusician,
  'annotations.common': (a) => a.isAdmin || hasStaff(a, 'ARTISTIQUE') || isChef(a),

  'roadmap.write': (a) => a.isAdmin || hasStaff(a, 'PRODUCTION'),
  'roadmap.receive': () => true,
  'stage.write': (a) => a.isAdmin || hasStaff(a, 'PRODUCTION'),
  'stage.read': () => true,

  'invites.setQuota': (a) => a.isAdmin || hasStaff(a, 'PRODUCTION'),
  'invites.invite': () => true,

  'announcements.write': (a) => a.isAdmin || hasStaff(a, 'PRODUCTION', 'ARTISTIQUE'),
  'announcements.read': () => true,
  'chat.use': () => true,

  'expenses.submit': () => true,
  'expenses.manage': (a) => a.isAdmin || hasStaff(a, 'ADMINISTRATIF'),
  'archive.request': () => true,
  'archive.view': (a) => a.isAdmin || hasStaff(a, 'ADMINISTRATIF'),

  'import.members': (a) => a.isAdmin || hasStaff(a, 'RECRUTEMENT'),
  'import.dates': (a) => a.isAdmin || hasStaff(a, 'PRODUCTION'),
  'import.works': (a) => a.isAdmin || hasStaff(a, 'ARTISTIQUE'),
};

export function can(actor: Actor, cap: Capability): boolean {
  return RULES[cap](actor);
}

export function allCapabilities(): Capability[] {
  return Object.keys(RULES) as Capability[];
}

/** Construit un Actor à partir d'une personne (les droits s'additionnent, F-MEM-04). */
export function actorOf(p: {
  isAdmin: boolean;
  isStaff: boolean;
  staffRoles: string;
  isMusician: boolean;
  musicianRole: string;
}): Actor {
  const roles = p.staffRoles
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean) as StaffRole[];
  return {
    isAdmin: p.isAdmin,
    isStaff: p.isStaff || p.isAdmin,
    staffRoles: roles,
    isMusician: p.isMusician,
    musicianRole: p.musicianRole === 'CHEF_PUPITRE' ? 'CHEF_PUPITRE' : 'TUTTISTE',
  };
}
