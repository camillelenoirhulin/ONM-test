// Données de démonstration : un ensemble fictif, un compte par rôle staff, une trentaine de musicien·ne·s,
// un projet avec des dates, des réponses de disponibilité, des affectations, un programme avec des partitions
// d'exemple (PDF générés, contenu fictif), une annonce, des messages et des notes de frais.
// Aucune donnée réelle : adresses en « .example » (réservé, ne reçoit jamais de courrier).
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { db } from '../src/lib/db';
import { hashPassword, MIN_PASSWORD } from '../src/lib/crypto';
import { issueLink } from '../src/lib/links';
import { putFile } from '../src/lib/storage';
import { pdfSafe } from '../src/lib/pdfdoc';
import { prefillRoadmap } from '../src/lib/roadmap';
import { instrumentByKey, sectionFor } from '../src/lib/catalog';
import { addDays, today } from '../src/lib/utils';

const password = process.env.SEED_PASSWORD || 'orchestre-demo';

async function samplePdf(title: string, part: string, pages = 3): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < pages; i++) {
    const p = doc.addPage([595.28, 841.89]);
    p.drawText(pdfSafe(title), { x: 50, y: 780, size: 22, font });
    p.drawText(pdfSafe(`${part} — page ${i + 1}/${pages}`), { x: 50, y: 750, size: 14, font });
    p.drawText(pdfSafe('Partition de démonstration (contenu fictif)'), { x: 50, y: 720, size: 10, font });
  }
  return Buffer.from(await doc.save());
}

interface Spec {
  first: string;
  last: string;
  main: string;
  chef?: boolean;
  also?: string[];
  part?: number; // 1 ou 2 pour les violons
}

const MUSICIANS: Spec[] = [
  { first: 'Anaïs', last: 'Girard', main: 'violon', chef: true, part: 1 },
  { first: 'Basile', last: 'Fontaine', main: 'violon', part: 1 },
  { first: 'Chloé', last: 'Marchand', main: 'violon', part: 1 },
  { first: 'Damien', last: 'Roche', main: 'violon', part: 2 },
  { first: 'Élodie', last: 'Perrin', main: 'violon', part: 2 },
  { first: 'Farid', last: 'Benali', main: 'violon', part: 2 },
  { first: 'Gaëlle', last: 'Moreau', main: 'alto', chef: true },
  { first: 'Hugo', last: 'Lambert', main: 'alto' },
  { first: 'Inès', last: 'Cordier', main: 'violoncelle', chef: true },
  { first: 'Jules', last: 'Vidal', main: 'violoncelle' },
  { first: 'Karine', last: 'Dupuis', main: 'violoncelle' },
  { first: 'Louis', last: 'Brun', main: 'contrebasse' },
  { first: 'Manon', last: 'Rey', main: 'flute', chef: true, also: ['piccolo'] },
  { first: 'Nathan', last: 'Colin', main: 'flute' },
  { first: 'Océane', last: 'Fabre', main: 'hautbois' },
  { first: 'Pierre', last: 'Leclerc', main: 'hautbois' },
  { first: 'Quitterie', last: 'Mallet', main: 'clarinette' },
  { first: 'Raphaël', last: 'Aubert', main: 'clarinette' },
  { first: 'Salomé', last: 'Guerin', main: 'basson' },
  { first: 'Théo', last: 'Chevalier', main: 'cor', chef: true },
  { first: 'Ursule', last: 'Mercier', main: 'cor' },
  { first: 'Valentin', last: 'Gautier', main: 'cor' },
  { first: 'Wendy', last: 'Faure', main: 'trompette' },
  { first: 'Xavier', last: 'Blanc', main: 'trompette' },
  { first: 'Yasmine', last: 'Lopez', main: 'trombone' },
  { first: 'Zacharie', last: 'Noël', main: 'tuba' },
  { first: 'Adèle', last: 'Pons', main: 'timbales', chef: true, also: ['percussions'] },
  { first: 'Bruno', last: 'Masson', main: 'percussions' },
  { first: 'Clara', last: 'Henry', main: 'harpe' },
  { first: 'Émile', last: 'Baron', main: 'piano' },
];

async function main() {
  if (await db.ensemble.count()) {
    console.log('La base contient déjà un ensemble : rien à faire (supprime dev.db pour repartir de zéro).');
    return;
  }
  if (password.length < MIN_PASSWORD) throw new Error(`SEED_PASSWORD doit faire au moins ${MIN_PASSWORD} caractères.`);

  const ens = await db.ensemble.create({ data: { name: 'Orchestre de démonstration' } });
  const eid = ens.id;
  const passwordHash = hashPassword(password);

  // ---- comptes admin et staff : un par rôle
  const staff = [
    { first: 'Alex', last: 'Admin', email: 'admin@demo.example', admin: true, roles: '' },
    { first: 'Pat', last: 'Production', email: 'production@demo.example', roles: 'PRODUCTION' },
    { first: 'Rémi', last: 'Recrutement', email: 'recrutement@demo.example', roles: 'RECRUTEMENT' },
    { first: 'Alix', last: 'Administratif', email: 'administratif@demo.example', roles: 'ADMINISTRATIF' },
    { first: 'Art', last: 'Artistique', email: 'artistique@demo.example', roles: 'ARTISTIQUE' },
  ];
  const staffByRole = new Map<string, string>();
  for (const s of staff) {
    const p = await db.person.create({
      data: { ensembleId: eid, firstName: s.first, lastName: s.last, email: s.email, loginEmail: s.email, passwordHash, isStaff: !s.admin, isAdmin: !!s.admin, staffRoles: s.roles, isMusician: false },
    });
    staffByRole.set(s.admin ? 'ADMIN' : s.roles, p.id);
  }
  // une personne à la fois staff (production) et musicienne : une seule identité, deux vues
  const both = await db.person.create({
    data: {
      ensembleId: eid, firstName: 'Camille', lastName: 'Double', email: 'double@demo.example', loginEmail: 'double@demo.example', passwordHash,
      isStaff: true, staffRoles: 'PRODUCTION,RECRUTEMENT', isMusician: true, instruments: 'violoncelle', mainInstrument: 'violoncelle',
    },
  });

  // ---- musicien·ne·s
  const people = [] as { id: string; spec: Spec; token: string }[];
  for (const spec of MUSICIANS) {
    const slug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');
    const p = await db.person.create({
      data: {
        ensembleId: eid, firstName: spec.first, lastName: spec.last, email: `${slug(spec.first)}.${slug(spec.last)}@demo.example`,
        instruments: [spec.main, ...(spec.also ?? [])].join(','), mainInstrument: spec.main,
        musicianRole: spec.chef ? 'CHEF_PUPITRE' : 'TUTTISTE', gdprConsentAt: new Date(), adultVerifiedAt: new Date(),
        memberships: { create: { status: Math.random() > 0.3 ? 'ADHERENT' : 'NON_ADHERENT', effectiveFrom: addDays(today(), -200) } },
      },
    });
    people.push({ id: p.id, spec, token: await issueLink(p.id) });
  }
  const chef = await db.person.create({
    data: { ensembleId: eid, firstName: 'Mathilde', lastName: 'Baguette', email: 'chef@demo.example', instruments: 'chef', mainInstrument: 'chef', gdprConsentAt: new Date() },
  });
  people.push({ id: chef.id, spec: { first: 'Mathilde', last: 'Baguette', main: 'chef' }, token: await issueLink(chef.id) });
  people.push({ id: both.id, spec: { first: 'Camille', last: 'Double', main: 'violoncelle' }, token: '' });

  // ---- projet et dates
  const project = await db.project.create({
    data: { ensembleId: eid, name: 'Concert de printemps', description: 'Trois pièces du répertoire romantique et français.', defaultLayout: 'SYMPHONIQUE', inviteQuota: 2, expectedHeadcount: 40 },
  });
  const t = today();
  const mk = (offset: number, type: string, status: string, startTime: string | null, city: string, venue: string) =>
    db.projectDate.create({ data: { ensembleId: eid, projectId: project.id, date: addDays(t, offset), type, status, startTime, city, venue } });
  const dPast = await mk(-10, 'R', 'VALIDEE', '19:30', 'Lyon', 'Salle de répétition');
  const d1 = await mk(14, 'R', 'VALIDEE', '19:30', 'Lyon', 'Salle de répétition');
  const d2 = await mk(20, 'RP', 'OPTION', '15:00', 'Lyon', 'Médiathèque');
  const d3 = await mk(27, 'C', 'VALIDEE', '20:30', 'Villeurbanne', 'Salle des fêtes');
  await mk(34, 'R', 'ETUDE', null, 'Lyon', 'Salle de répétition');

  // ---- demandes de disponibilité, réponses, affectations
  const musicians = people.filter((p) => p.token || p.id === both.id);
  const answers = ['DISPONIBLE', 'DISPONIBLE', null, 'INDISPONIBLE', 'A_CONFIRMER'] as const;
  let n = 0;
  for (const d of [d1, d2, d3]) {
    for (const pe of musicians) {
      const answer = answers[(n++ + (d === d3 ? 2 : 0)) % answers.length];
      await db.availability.create({
        data: { ensembleId: eid, dateId: d.id, personId: pe.id, requestedById: staffByRole.get('RECRUTEMENT'), answer, answeredAt: answer ? new Date() : null },
      });
    }
  }
  const seatCount = new Map<string, number>();
  for (const d of [dPast, d1, d3]) {
    seatCount.clear();
    for (const pe of musicians) {
      if (d !== dPast) {
        const av = await db.availability.findUnique({ where: { dateId_personId: { dateId: d.id, personId: pe.id } } });
        if (av?.answer !== 'DISPONIBLE') continue;
      }
      const section = sectionFor(pe.spec.main, pe.spec.part);
      if (!section) continue;
      const seat = (seatCount.get(section) ?? 0) + 1;
      seatCount.set(section, seat);
      await db.assignment.create({ data: { ensembleId: eid, dateId: d.id, personId: pe.id, sectionKey: section, seat: String(seat), assignedById: staffByRole.get('RECRUTEMENT') } });
    }
  }
  await db.roadmap.create({ data: { ensembleId: eid, dateId: d3.id, sections: prefillRoadmap(d3, project).sections.join(','), contentJson: JSON.stringify(prefillRoadmap(d3, project).content) } });

  // ---- programme, pièces et partitions d'exemple
  const program = await db.program.create({ data: { ensembleId: eid, name: 'Programme de printemps', projectId: project.id, hidden: false } });
  const repertoire = [
    { title: 'Danse macabre', composer: 'Camille Saint-Saëns', durationSec: 8 * 60 + 30 },
    { title: 'Pavane', composer: 'Gabriel Fauré', durationSec: 6 * 60 },
    { title: 'Pièce du bis', composer: 'À définir', durationSec: 3 * 60 },
  ];
  const parts = [
    { key: 'violon', n: 1, label: 'Violon 1' }, { key: 'violon', n: 2, label: 'Violon 2' }, { key: 'alto', n: null, label: 'Alto' },
    { key: 'violoncelle', n: null, label: 'Violoncelle' }, { key: 'contrebasse', n: null, label: 'Contrebasse' },
    { key: 'flute', n: 1, label: 'Flûte 1' }, { key: 'hautbois', n: 1, label: 'Hautbois 1' }, { key: 'clarinette', n: 1, label: 'Clarinette 1' },
    { key: 'cor', n: 1, label: 'Cor 1' }, { key: 'trompette', n: 1, label: 'Trompette 1' },
  ];
  const projectPeople = await db.assignment.findMany({ where: { dateId: d1.id }, select: { personId: true, sectionKey: true } });
  let position = 1;
  for (const r of repertoire) {
    const piece = await db.piece.create({ data: { ensembleId: eid, title: r.title, composer: r.composer, durationSec: r.durationSec, listenLinks: '' } });
    await db.programItem.create({ data: { programId: program.id, pieceId: piece.id, position: position++ } });
    const files = [...parts.map((p) => ({ ...p, kind: 'PART' })), { key: 'chef', n: null, label: 'Conducteur', kind: 'CONDUCTOR' }];
    for (const f of files) {
      const data = await samplePdf(r.title, f.label, f.kind === 'CONDUCTOR' ? 6 : 3);
      const inst = instrumentByKey(f.key);
      const section = f.kind === 'CONDUCTOR' ? 'chef' : sectionFor(f.key, f.n);
      const file = await db.scoreFile.create({
        data: {
          ensembleId: eid, pieceId: piece.id, originalName: `${String(position - 1).padStart(2, '0')} - ${r.title} - ${f.label}.pdf`,
          storageKey: await putFile('scores', data), size: data.length, pages: f.kind === 'CONDUCTOR' ? 6 : 3, kind: f.kind,
          pieceNumber: position - 1, titleHint: r.title, instrumentKey: f.kind === 'CONDUCTOR' ? null : f.key, partNumber: f.n,
          partLabel: f.label, pupitre: f.kind === 'CONDUCTOR' ? 'DIRECTION' : (inst?.pupitre ?? 'AUTRES'), sectionKey: section,
          validatedAt: new Date(), validatedById: staffByRole.get('ARTISTIQUE'),
        },
      });
      const readers = new Set([...projectPeople.filter((a) => a.sectionKey === section).map((a) => a.personId)]);
      if (f.kind === 'CONDUCTOR') readers.add(chef.id);
      for (const personId of readers) await db.partAssignment.create({ data: { scoreFileId: file.id, personId, status: 'VALIDATED' } });
    }
  }

  // ---- communication et frais
  await db.announcement.create({
    data: { ensembleId: eid, authorId: staffByRole.get('PRODUCTION')!, title: 'Bienvenue dans le nouvel espace', body: 'Réponds aux demandes de disponibilité depuis ton téléphone : un seul geste par date.', sentAt: new Date() },
  });
  const general = await db.channel.create({ data: { ensembleId: eid, kind: 'GENERAL', refId: 'general', name: 'Général' } });
  await db.message.create({ data: { channelId: general.id, authorId: people[0].id, body: 'Bonjour à tou·te·s ! Quelqu’un a une place en voiture depuis la gare ?' } });
  await db.expense.create({
    data: { ensembleId: eid, personId: people[1].id, expenseDate: addDays(t, -9), projectId: project.id, category: 'TRANSPORT', amountCents: 2450, description: 'Train aller-retour pour la répétition', status: 'SOUMISE', submittedAt: new Date() },
  });
  await db.expense.create({
    data: { ensembleId: eid, personId: people[2].id, expenseDate: addDays(t, -8), projectId: project.id, category: 'REPAS', amountCents: 1290, description: 'Repas avant la répétition', status: 'BROUILLON' },
  });

  console.log('\nDonnées de démonstration créées.\n');
  console.log(`Comptes (mot de passe : ${password}) :`);
  for (const s of staff) console.log(`  - ${s.email}  (${s.admin ? 'administrateur' : s.roles})`);
  console.log('  - double@demo.example  (production + recrutement, et musicien·ne : bascule vers « Mon espace musicien·ne »)');
  const base = (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/$/, '');
  console.log('\nLiens personnels de musicien·ne·s (à ne partager avec personne) :');
  for (const pe of people.filter((x) => x.token).slice(0, 3)) console.log(`  - ${pe.spec.first} ${pe.spec.last} : ${base}/m/${pe.token}`);
  console.log(`  - Chef d'orchestre : ${base}/m/${people.find((x) => x.id === chef.id)!.token}\n`);
}

main()
  .then(() => db.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await db.$disconnect();
    process.exit(1);
  });
