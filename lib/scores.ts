// Partitions : dépôt, rattachement, découpage, répartition (« qui lit quoi »), accès et URL signées.
import { PDFDocument } from 'pdf-lib';
import type { Person, ScoreFile } from '@prisma/client';
import { db } from './db';
import { getFile, putFile } from './storage';
import { sign, verifySignature } from './crypto';
import { enqueue, type JobCtx } from './jobs';
import { parsePageHeader, parseScoreFilename, titleSimilarity } from './nomenclature';
import { groupOfPerson, groupOfPupitre, instrumentLabel, sectionFor, instrumentByKey } from './catalog';
import { normalizeText } from './utils';

export const MAX_PDF_BYTES = 60 * 1024 * 1024;

// ---------------------------------------------------------------- dépôt

export interface IngestResult {
  created: ScoreFile[];
  errors: string[];
}

/** Dépôt de PDF en vrac (F-PAR-01). Chaque fichier est analysé (F-PRO-04) et rattaché à une pièce si le titre correspond. */
export async function ingestScoreFiles(ensembleId: string, uploaderId: string, files: File[], opts: { pieceId?: string } = {}): Promise<IngestResult> {
  const created: ScoreFile[] = [];
  const errors: string[] = [];
  const pieces = opts.pieceId ? [] : await db.piece.findMany({ where: { ensembleId } });
  for (const f of files) {
    if (!f.size) continue;
    if (!/\.pdf$/i.test(f.name)) {
      errors.push(`${f.name} : seuls les PDF sont acceptés.`);
      continue;
    }
    if (f.size > MAX_PDF_BYTES) {
      errors.push(`${f.name} : fichier trop lourd (60 Mo maximum).`);
      continue;
    }
    const buf = Buffer.from(await f.arrayBuffer());
    if (buf.subarray(0, 5).toString('latin1') !== '%PDF-') {
      errors.push(`${f.name} : ce fichier n'est pas un PDF valide.`);
      continue;
    }
    let pages: number;
    try {
      pages = (await PDFDocument.load(buf, { ignoreEncryption: true, updateMetadata: false })).getPageCount();
    } catch {
      errors.push(`${f.name} : PDF illisible ou protégé.`);
      continue;
    }
    const parsed = parseScoreFilename(f.name);
    let pieceId = opts.pieceId ?? null;
    if (!pieceId && parsed.title) {
      let best = 0;
      for (const p of pieces) {
        const s = titleSimilarity(parsed.title, p.title);
        if (s > best && s >= 0.75) {
          best = s;
          pieceId = p.id;
        }
      }
    }
    const storageKey = await putFile('scores', buf);
    const row = await db.scoreFile.create({
      data: {
        ensembleId,
        pieceId,
        originalName: f.name,
        storageKey,
        size: buf.length,
        pages,
        kind: parsed.kind,
        pieceNumber: parsed.pieceNumber,
        titleHint: parsed.title,
        instrumentKey: parsed.instrumentKey,
        partNumber: parsed.partNumber,
        personHint: parsed.personHint,
        partLabel: parsed.partLabel,
        pupitre: parsed.pupitre,
        sectionKey: parsed.sectionKey,
        uploadedById: uploaderId,
      },
    });
    created.push(row);
    if (parsed.kind === 'FULL') await enqueue(ensembleId, 'score.analyze', { scoreFileId: row.id });
  }
  return { created, errors };
}

/** Quand une pièce est ajoutée à un programme ou à un projet : rattache les fichiers en vrac dont le titre correspond. */
export async function attachPendingFiles(ensembleId: string, pieceId: string): Promise<number> {
  const piece = await db.piece.findFirst({ where: { id: pieceId, ensembleId } });
  if (!piece) return 0;
  const pending = await db.scoreFile.findMany({ where: { ensembleId, pieceId: null } });
  let n = 0;
  for (const f of pending) {
    if (titleSimilarity(f.titleHint, piece.title) >= 0.75) {
      await db.scoreFile.update({ where: { id: f.id }, data: { pieceId } });
      n++;
    }
  }
  return n;
}

// ---------------------------------------------------------------- découpage

export interface SplitItem {
  label: string;
  kind: 'PART' | 'CONDUCTOR';
  instrumentKey: string | null;
  partNumber: number | null;
  sectionKey: string | null;
  pupitre: string;
  from: number; // pages, 1-based, bornes incluses
  to: number;
}

function itemFor(kind: 'PART' | 'CONDUCTOR', instrumentKey: string | null, partNumber: number | null, from: number): SplitItem {
  if (kind === 'CONDUCTOR') {
    return { label: 'Conducteur', kind, instrumentKey: null, partNumber: null, sectionKey: null, pupitre: 'DIRECTION', from, to: from };
  }
  const inst = instrumentByKey(instrumentKey);
  return {
    label: instrumentKey ? `${instrumentLabel(instrumentKey)}${partNumber ? ` ${partNumber}` : ''}` : 'À identifier',
    kind,
    instrumentKey,
    partNumber,
    sectionKey: sectionFor(instrumentKey, partNumber),
    pupitre: inst?.pupitre ?? 'AUTRES',
    from,
    to: from,
  };
}

/** Propose un découpage d'après l'en-tête de chaque page. Toujours à vérifier à la main (F-PAR-03). */
export function buildSplitPlan(pageTexts: string[], pageCount: number): SplitItem[] {
  const n = Math.max(pageCount, pageTexts.length);
  const items: SplitItem[] = [];
  let cur: SplitItem | null = null;
  for (let i = 0; i < n; i++) {
    const h = parsePageHeader(pageTexts[i] ?? '');
    const label: { kind: 'PART' | 'CONDUCTOR'; instrumentKey: string | null; partNumber: number | null } | null = h.conductor
      ? { kind: 'CONDUCTOR', instrumentKey: null, partNumber: null }
      : h.instrumentKey
        ? { kind: 'PART', instrumentKey: h.instrumentKey, partNumber: h.partNumber }
        : null;
    const changed = label && (!cur || cur.kind !== label.kind || cur.instrumentKey !== label.instrumentKey || cur.partNumber !== label.partNumber);
    if (label && changed) {
      cur = itemFor(label.kind, label.instrumentKey, label.partNumber, i + 1);
      items.push(cur);
    } else if (cur) {
      cur.to = i + 1;
    } else {
      cur = itemFor('PART', null, null, i + 1);
      items.push(cur);
    }
  }
  return items;
}

export async function analyzeJob(payload: { scoreFileId: string }, ctx: JobCtx): Promise<{ parts: number }> {
  const f = await db.scoreFile.findUniqueOrThrow({ where: { id: payload.scoreFileId } });
  await db.scoreFile.update({ where: { id: f.id }, data: { splitState: 'ANALYZING' } });
  await ctx.progress(10, 'Lecture du PDF…');
  const buf = await getFile(f.storageKey);
  let texts: string[] = [];
  try {
    const { extractText, getDocumentProxy } = await import('unpdf');
    const pdf = await getDocumentProxy(new Uint8Array(buf));
    await ctx.progress(30, 'Analyse des en-têtes de pages…');
    const r = await extractText(pdf, { mergePages: false });
    texts = (r.text as unknown as string[]) ?? [];
  } catch (e) {
    console.warn('[scores] extraction de texte impossible, découpage manuel requis', e);
  }
  const plan = buildSplitPlan(texts, f.pages ?? texts.length);
  await db.scoreFile.update({ where: { id: f.id }, data: { planJson: JSON.stringify(plan), splitState: 'PLAN_READY' } });
  return { parts: plan.length };
}

export async function splitJob(payload: { scoreFileId: string; plan: SplitItem[] }, ctx: JobCtx): Promise<{ created: number }> {
  const f = await db.scoreFile.findUniqueOrThrow({ where: { id: payload.scoreFileId } });
  const src = await PDFDocument.load(await getFile(f.storageKey), { ignoreEncryption: true });
  const total = src.getPageCount();
  let created = 0;
  const plan = payload.plan;
  for (let i = 0; i < plan.length; i++) {
    const it = plan[i];
    const from = Math.max(1, Math.min(total, it.from));
    const to = Math.max(from, Math.min(total, it.to));
    const out = await PDFDocument.create();
    const idx = Array.from({ length: to - from + 1 }, (_, k) => from - 1 + k);
    (await out.copyPages(src, idx)).forEach((p) => out.addPage(p));
    const bytes = Buffer.from(await out.save());
    const storageKey = await putFile('scores', bytes);
    await db.scoreFile.create({
      data: {
        ensembleId: f.ensembleId,
        pieceId: f.pieceId,
        originalName: `${f.originalName.replace(/\.pdf$/i, '')} — ${it.label}.pdf`,
        storageKey,
        size: bytes.length,
        pages: idx.length,
        kind: it.kind,
        pieceNumber: f.pieceNumber,
        titleHint: f.titleHint,
        instrumentKey: it.instrumentKey,
        partNumber: it.partNumber,
        partLabel: it.label,
        pupitre: it.pupitre,
        sectionKey: it.sectionKey,
        parentId: f.id,
        uploadedById: f.uploadedById,
        // validatedAt reste vide : vérification manuelle obligatoire avant toute distribution
      },
    });
    created++;
    await ctx.progress(((i + 1) / plan.length) * 100, `Partie ${i + 1} / ${plan.length}`);
  }
  await db.scoreFile.update({ where: { id: f.id }, data: { splitState: 'SPLIT' } });
  return { created };
}

/** Valide une série de fichiers (vérification manuelle faite). */
export async function validateScores(ensembleId: string, ids: string[], validatorId: string): Promise<number> {
  const r = await db.scoreFile.updateMany({
    where: { ensembleId, id: { in: ids }, validatedAt: null, kind: { not: 'FULL' } },
    data: { validatedAt: new Date(), validatedById: validatorId },
  });
  return r.count;
}

// ---------------------------------------------------------------- « qui lit quoi » : propositions (F-PRO-05)

export interface ProposalPerson {
  id: string;
  firstName: string;
  lastName: string;
  usualName: string | null;
  instruments: string;
  mainInstrument: string | null;
  sectionKey: string | null; // section de son affectation
  seat: string | null;
}
export interface ProposalFile {
  id: string;
  pieceId: string | null;
  kind: string;
  instrumentKey: string | null;
  partNumber: number | null;
  personHint: string | null;
  sectionKey: string | null;
}
export interface Proposal {
  fileId: string;
  personId: string;
  score: number;
  reason: string;
}

const STRING_SECTIONS = new Set(['violon1', 'violon2', 'alto', 'violoncelle', 'contrebasse']);

function plays(p: ProposalPerson, instrumentKey: string): boolean {
  const list = p.instruments.split(',').map((s) => s.trim());
  if (p.mainInstrument) list.push(p.mainInstrument);
  return list.includes(instrumentKey);
}

export function nameMatches(p: Pick<ProposalPerson, 'firstName' | 'lastName' | 'usualName'>, hint: string): boolean {
  const h = normalizeText(hint);
  if (!h) return false;
  const names = [p.firstName, p.usualName ?? '', p.lastName, `${p.firstName} ${p.lastName}`, `${p.lastName} ${p.firstName}`].map(normalizeText).filter(Boolean);
  return names.includes(h) || h.split(' ').every((w) => names.includes(w));
}

/**
 * Croise l'instrument de la personne et le nom de la partition : prénom ou rôle dans le nom du fichier d'abord,
 * puis instrument, section (violons I/II) et place (flûte 1, 2, 3). Le staff corrige puis valide.
 */
export function proposeAssignments(people: ProposalPerson[], files: ProposalFile[], existing: Set<string>): Proposal[] {
  const out: Proposal[] = [];
  const hintOwners = new Map<string, boolean>(); // fichier → quelqu'un porte-t-il ce nom ?
  for (const f of files) if (f.personHint) hintOwners.set(f.id, people.some((p) => nameMatches(p, f.personHint!)));

  const pieceIds = [...new Set(files.map((f) => f.pieceId))];
  for (const person of people) {
    for (const pieceId of pieceIds) {
      const cands: Proposal[] = [];
      for (const f of files.filter((x) => x.pieceId === pieceId)) {
        if (existing.has(`${f.id}:${person.id}`)) continue;
        if (f.kind === 'CONDUCTOR') {
          if (plays(person, 'chef')) cands.push({ fileId: f.id, personId: person.id, score: 80, reason: 'Conducteur pour le chef' });
          continue;
        }
        if (f.kind !== 'PART' || !f.instrumentKey) continue;
        if (f.personHint) {
          if (nameMatches(person, f.personHint)) {
            cands.push({ fileId: f.id, personId: person.id, score: 100, reason: `Le nom « ${f.personHint} » figure dans la partition` });
            continue;
          }
          if (hintOwners.get(f.id)) continue; // cette partie est nominative pour quelqu'un d'autre
        }
        if (!plays(person, f.instrumentKey)) continue;
        let score = 60;
        let reason = `Instrument : ${instrumentLabel(f.instrumentKey)}`;
        if (STRING_SECTIONS.has(f.sectionKey ?? '')) {
          if (person.sectionKey && STRING_SECTIONS.has(person.sectionKey) && person.sectionKey !== f.sectionKey && f.instrumentKey === 'violon') continue;
          if (person.sectionKey === f.sectionKey) {
            score = 90;
            reason += ` · section ${f.sectionKey}`;
          }
        } else if (f.partNumber && person.seat && /^\d+$/.test(person.seat)) {
          if (Number(person.seat) === f.partNumber) {
            score = 90;
            reason += ` · place ${f.partNumber}`;
          } else score = 30;
        } else if (f.partNumber) score = 50;
        cands.push({ fileId: f.id, personId: person.id, score, reason });
      }
      if (!cands.length) continue;
      const max = Math.max(...cands.map((c) => c.score));
      out.push(...cands.filter((c) => c.score === max));
    }
  }
  return out;
}

// ---------------------------------------------------------------- accès des musicien·ne·s (F-PAR-05)

export interface VisibleScore {
  file: ScoreFile;
  projectId: string;
  projectName: string;
  pieceId: string;
  pieceTitle: string;
  open: boolean; // ouverture du matériel atteinte
  opensAt: Date | null;
  needsCode: boolean; // code d'accès du projet à saisir (F-PAR-09)
}

/**
 * Partitions visibles d'un·e musicien·ne : parties validées et attribuées, pour les projets où il ou elle est affecté·e.
 * Un·e chef·fe de pupitre voit en plus toutes les parties de son groupe d'instruments.
 */
export async function musicianScores(person: Person): Promise<VisibleScore[]> {
  const now = new Date();
  const projects = await db.project.findMany({
    where: {
      ensembleId: person.ensembleId,
      archivedAt: null,
      dates: { some: { status: { not: 'ANNULEE' }, assignments: { some: { personId: person.id } } } },
    },
    include: {
      programs: {
        where: { archivedAt: null, hidden: false }, // un programme en préparation reste masqué (F-PRO-08)
        include: {
          items: {
            include: {
              piece: {
                include: {
                  scores: {
                    where: { validatedAt: { not: null }, kind: { not: 'FULL' } },
                    include: { assignments: { where: { personId: person.id, status: 'VALIDATED' } } },
                  },
                },
              },
            },
          },
        },
      },
    },
  });
  const granted = new Set((await db.projectAccess.findMany({ where: { personId: person.id } })).map((a) => a.projectId));
  const isChef = person.musicianRole === 'CHEF_PUPITRE';
  const myGroup = groupOfPerson(person);
  const out: VisibleScore[] = [];
  const seen = new Set<string>();
  for (const project of projects) {
    for (const program of project.programs) {
      for (const item of program.items) {
        for (const file of item.piece.scores) {
          const key = `${project.id}:${file.id}`;
          if (seen.has(key)) continue;
          const mine = file.assignments.length > 0;
          const section = isChef && file.kind === 'PART' && groupOfPupitre(file.pupitre) === myGroup;
          if (!mine && !section) continue;
          seen.add(key);
          out.push({
            file,
            projectId: project.id,
            projectName: project.name,
            pieceId: item.piece.id,
            pieceTitle: item.piece.title,
            open: !project.materialOpensAt || project.materialOpensAt <= now,
            opensAt: project.materialOpensAt,
            needsCode: !!project.accessCode && !granted.has(project.id),
          });
        }
      }
    }
  }
  return out;
}

export async function canMusicianView(person: Person, fileId: string): Promise<boolean> {
  const list = await musicianScores(person);
  return list.some((v) => v.file.id === fileId && v.open && !v.needsCode);
}

// ---------------------------------------------------------------- URL signées (valables une heure)

export const SCORE_URL_TTL = 3600;

export function signedScoreUrl(fileId: string, personId: string, opts: { download?: boolean } = {}): string {
  const exp = Math.floor(Date.now() / 1000) + SCORE_URL_TTL;
  const sig = sign(`score:${fileId}:${personId}:${exp}`);
  return `/api/files/score/${fileId}?p=${personId}&e=${exp}&s=${sig}${opts.download ? '&dl=1' : ''}`;
}

export function verifyScoreSignature(fileId: string, personId: string, exp: string, sig: string): boolean {
  const e = Number(exp);
  if (!Number.isFinite(e) || e < Math.floor(Date.now() / 1000)) return false;
  return verifySignature(`score:${fileId}:${personId}:${e}`, sig);
}
