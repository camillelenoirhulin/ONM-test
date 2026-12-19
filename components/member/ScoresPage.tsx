import { musicianScores, signedScoreUrl, type VisibleScore } from '@/lib/scores';
import { pupitreLabel } from '@/lib/catalog';
import { fmtDayLong, formatBytes } from '@/lib/utils';
import { Empty, Flash } from '@/components/ui';
import { unlockProject } from '@/app/member-actions';
import { Hidden } from './parts';
import type { MemberPageProps } from './route';

export async function ScoresPage({ ctx, sp }: MemberPageProps) {
  const list = await musicianScores(ctx.person);
  const byProject = new Map<string, { name: string; open: boolean; opensAt: Date | null; needsCode: boolean; pieces: Map<string, { title: string; files: VisibleScore[] }> }>();
  for (const v of list) {
    const p = byProject.get(v.projectId) ?? { name: v.projectName, open: v.open, opensAt: v.opensAt, needsCode: v.needsCode, pieces: new Map() };
    const piece = p.pieces.get(v.pieceId) ?? { title: v.pieceTitle, files: [] };
    piece.files.push(v);
    p.pieces.set(v.pieceId, piece);
    byProject.set(v.projectId, p);
  }

  return (
    <>
      <header className="mhead">
        <h1>Mes partitions</h1>
        <p className="muted">Tes parties, pièce par pièce. Chaque fichier porte ton nom en filigrane : ne le partage pas.</p>
      </header>
      <Flash sp={sp} />
      {byProject.size === 0 ? (
        <Empty>Aucune partition pour l’instant. Elles apparaissent ici quand l’équipe les a vérifiées et te les a attribuées, pour les projets où tu es affecté·e.</Empty>
      ) : (
        [...byProject.entries()].map(([projectId, p]) => (
          <section key={projectId}>
            <h2>{p.name}</h2>
            {!p.open ? (
              <p className="card todo">Le matériel de ce projet s’ouvre le {fmtDayLong(p.opensAt)}.</p>
            ) : p.needsCode ? (
              <form action={unlockProject} className="card">
                <Hidden ctx={ctx} />
                <input type="hidden" name="projectId" value={projectId} />
                <div className="field">
                  <label htmlFor={`code-${projectId}`}>Code d’accès du projet</label>
                  <input id={`code-${projectId}`} name="code" type="text" required autoComplete="off" />
                  <div className="hint">Le code t’a été communiqué par l’équipe.</div>
                </div>
                <button className="btn primary" type="submit">
                  Déverrouiller
                </button>
              </form>
            ) : (
              [...p.pieces.entries()].map(([pieceId, piece]) => (
                <article key={pieceId} className="card">
                  <h3 style={{ marginTop: 0 }}>{piece.title}</h3>
                  {piece.files.map((v) => (
                    <div key={v.file.id} className="row between" style={{ padding: '.35rem 0', borderTop: '1px solid var(--line)' }}>
                      <div>
                        <strong>{v.file.partLabel || v.file.originalName}</strong>
                        <div className="small muted">
                          {pupitreLabel(v.file.pupitre)} · {v.file.pages ?? '?'} p. · {formatBytes(v.file.size)}
                        </div>
                      </div>
                      <div className="row">
                        <a className="btn sm primary" href={signedScoreUrl(v.file.id, ctx.person.id)} target="_blank" rel="noreferrer">
                          Ouvrir
                        </a>
                        <a className="btn sm" href={signedScoreUrl(v.file.id, ctx.person.id, { download: true })}>
                          Télécharger
                        </a>
                      </div>
                    </div>
                  ))}
                </article>
              ))
            )}
          </section>
        ))
      )}
    </>
  );
}
