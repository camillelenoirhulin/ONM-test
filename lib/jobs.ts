// Tâches de fond (F-PAR-02) : le traitement continue côté serveur même si l'utilisateur quitte la page ;
// l'écran interroge /api/jobs/<id> pour afficher la progression.
// Implémentation volontairement simple (même processus Node, table Job). En production à plus grande
// échelle, remplacer `enqueue` par une vraie file (pg-boss, BullMQ…) sans toucher aux handlers.
import { db } from './db';

export interface JobCtx {
  progress: (pct: number, message?: string) => Promise<void>;
}

export async function enqueue(ensembleId: string, kind: string, payload: unknown): Promise<string> {
  const job = await db.job.create({ data: { ensembleId, kind, payload: JSON.stringify(payload) } });
  setTimeout(() => {
    void runJob(job.id);
  }, 0);
  return job.id;
}

async function dispatch(kind: string, payload: unknown, ctx: JobCtx): Promise<unknown> {
  const scores = await import('./scores');
  if (kind === 'score.analyze') return scores.analyzeJob(payload as { scoreFileId: string }, ctx);
  if (kind === 'score.split') return scores.splitJob(payload as Parameters<typeof scores.splitJob>[0], ctx);
  throw new Error(`Tâche inconnue : ${kind}`);
}

export async function runJob(id: string): Promise<void> {
  const job = await db.job.findUnique({ where: { id } });
  if (!job || job.status !== 'QUEUED') return;
  await db.job.update({ where: { id }, data: { status: 'RUNNING', progress: 1 } });
  const ctx: JobCtx = {
    progress: async (pct, message) => {
      await db.job.update({ where: { id }, data: { progress: Math.max(0, Math.min(100, Math.round(pct))), message: message ?? undefined } });
    },
  };
  try {
    const result = await dispatch(job.kind, job.payload ? JSON.parse(job.payload) : {}, ctx);
    await db.job.update({ where: { id }, data: { status: 'DONE', progress: 100, result: result === undefined ? null : JSON.stringify(result) } });
  } catch (e) {
    console.error('[job] échec', job.kind, e);
    await db.job.update({ where: { id }, data: { status: 'FAILED', message: e instanceof Error ? e.message : String(e) } });
  }
}

/** Relance les tâches restées en attente ou « en cours » depuis plus de 10 minutes (redémarrage du serveur). */
export async function requeueStale(): Promise<number> {
  const cutoff = new Date(Date.now() - 10 * 60 * 1000);
  const stale = await db.job.findMany({ where: { OR: [{ status: 'QUEUED' }, { status: 'RUNNING', updatedAt: { lt: cutoff } }] } });
  for (const j of stale) {
    await db.job.update({ where: { id: j.id }, data: { status: 'QUEUED', progress: 0 } });
    await runJob(j.id);
  }
  return stale.length;
}
