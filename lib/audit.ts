// Journal d'audit : accès aux partitions, exports, accès aux liens personnels, RIB, rôles, archivages…
import { db } from './db';

export interface AuditInput {
  ensembleId?: string | null;
  actorId?: string | null;
  actorLabel?: string | null;
  action: string;
  entity?: string;
  entityId?: string;
  meta?: Record<string, unknown>;
}

export async function audit(input: AuditInput): Promise<void> {
  let ip: string | null = null;
  try {
    // import dynamique : ce module sert aussi aux scripts hors requête (tâche planifiée)
    const { headers } = await import('next/headers');
    const h = await headers();
    ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? h.get('x-real-ip') ?? null;
  } catch {
    // hors d'une requête
  }
  try {
    await db.auditLog.create({
      data: {
        ensembleId: input.ensembleId ?? null,
        actorId: input.actorId ?? null,
        actorLabel: input.actorLabel ?? null,
        action: input.action,
        entity: input.entity,
        entityId: input.entityId,
        meta: input.meta ? JSON.stringify(input.meta) : null,
        ip,
      },
    });
  } catch (e) {
    console.error('[audit] échec de journalisation', e);
  }
}
