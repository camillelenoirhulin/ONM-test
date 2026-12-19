import { db } from '@/lib/db';
import { EXPENSE_CATEGORIES, expenseCategoryLabel, expenseStatusLabel } from '@/lib/catalog';
import { signedReceiptUrl } from '@/lib/expenses';
import { centsToEur, fmtDay, isoDay, today } from '@/lib/utils';
import { ConfirmSubmit } from '@/components/client';
import { Empty, Flash, pick } from '@/components/ui';
import { deleteExpense, saveExpense, submitExpense } from '@/app/member-actions';
import { Hidden } from './parts';
import type { MemberPageProps } from './route';

const BADGE: Record<string, string> = { BROUILLON: 'gray', SOUMISE: 'warn', VALIDEE: 'info', REFUSEE: 'err', REMBOURSEE: 'ok' };

export async function ExpensesPage({ ctx, sp }: MemberPageProps) {
  const p = ctx.person;
  const editId = pick(sp, 'edit');
  const [rows, projects] = await Promise.all([
    db.expense.findMany({ where: { personId: p.id }, orderBy: [{ expenseDate: 'desc' }, { createdAt: 'desc' }], take: 100 }),
    db.project.findMany({ where: { ensembleId: p.ensembleId, archivedAt: null }, orderBy: { name: 'asc' } }),
  ]);
  const editing = editId ? rows.find((r) => r.id === editId && ['BROUILLON', 'REFUSEE'].includes(r.status)) : undefined;
  const open = rows.filter((r) => ['SOUMISE', 'VALIDEE'].includes(r.status)).reduce((s, r) => s + r.amountCents, 0);

  return (
    <>
      <header className="mhead">
        <h1>Mes notes de frais</h1>
        {open > 0 && <p className="muted">En cours de traitement : {centsToEur(open)}</p>}
        {!p.ribKey && (
          <p className="badge warn">
            Pense à déposer ton RIB dans « Mes infos » pour être remboursé·e.
          </p>
        )}
      </header>
      <Flash sp={sp} />

      <form action={saveExpense} className="card">
        <Hidden ctx={ctx} />
        {editing && <input type="hidden" name="expenseId" value={editing.id} />}
        <h2 style={{ marginTop: 0 }}>{editing ? 'Modifier la note' : 'Nouvelle note de frais'}</h2>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="expenseDate">Date de la dépense</label>
            <input id="expenseDate" name="expenseDate" type="date" required defaultValue={isoDay(editing?.expenseDate ?? today())} max={isoDay(today())} />
          </div>
          <div className="field">
            <label htmlFor="amount">Montant (€)</label>
            <input id="amount" name="amount" type="text" inputMode="decimal" required defaultValue={editing ? (editing.amountCents / 100).toFixed(2).replace('.', ',') : ''} placeholder="24,50" />
          </div>
          <div className="field">
            <label htmlFor="category">Catégorie</label>
            <select id="category" name="category" defaultValue={editing?.category ?? 'TRANSPORT'}>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="projectId">Projet concerné</label>
            <select id="projectId" name="projectId" defaultValue={editing?.projectId ?? ''}>
              <option value="">—</option>
              {projects.map((pr) => (
                <option key={pr.id} value={pr.id}>
                  {pr.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="description">Description</label>
          <input id="description" name="description" type="text" required maxLength={300} defaultValue={editing?.description ?? ''} placeholder="Train Lyon–Paris, aller-retour" />
        </div>
        <div className="field">
          <label htmlFor="receipt">Justificatif (photo ou PDF, 8 Mo max.){editing?.receiptKey ? ' — un fichier existe déjà, il sera remplacé si tu en envoies un autre' : ''}</label>
          <input id="receipt" name="receipt" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" capture="environment" />
        </div>
        <div className="row">
          <button className="btn primary" type="submit" name="op" value="submit">
            Envoyer à l’équipe
          </button>
          <button className="btn" type="submit" name="op" value="draft">
            Garder en brouillon
          </button>
        </div>
      </form>

      <section>
        <h2>Historique</h2>
        {rows.length === 0 ? (
          <Empty>Aucune note de frais.</Empty>
        ) : (
          rows.map((r) => (
            <article key={r.id} className="card">
              <div className="row between">
                <strong>{centsToEur(r.amountCents)}</strong>
                <span className={`badge ${BADGE[r.status] ?? 'gray'}`}>{expenseStatusLabel(r.status)}</span>
              </div>
              <p style={{ margin: '.2rem 0' }}>
                {r.description} <span className="small muted">· {expenseCategoryLabel(r.category)} · {fmtDay(r.expenseDate)}</span>
              </p>
              {r.status === 'REFUSEE' && r.refusalReason && <p className="badge err">Refusée : {r.refusalReason}</p>}
              {r.status === 'REMBOURSEE' && <p className="small muted">Remboursée le {fmtDay(r.reimbursedAt)}.</p>}
              <div className="row">
                {r.receiptKey && (
                  <a className="btn sm" href={signedReceiptUrl(r.id, p.id)} target="_blank" rel="noreferrer">
                    Justificatif
                  </a>
                )}
                {['BROUILLON', 'REFUSEE'].includes(r.status) && (
                  <>
                    <a className="btn sm" href={`${ctx.base}/frais?edit=${r.id}`}>
                      Modifier
                    </a>
                    <form action={submitExpense}>
                      <Hidden ctx={ctx} />
                      <input type="hidden" name="expenseId" value={r.id} />
                      <button className="btn sm primary" type="submit">
                        {r.status === 'REFUSEE' ? 'Renvoyer' : 'Envoyer'}
                      </button>
                    </form>
                    <form action={deleteExpense}>
                      <Hidden ctx={ctx} />
                      <input type="hidden" name="expenseId" value={r.id} />
                      <ConfirmSubmit message="Supprimer cette note de frais ?">Supprimer</ConfirmSubmit>
                    </form>
                  </>
                )}
              </div>
            </article>
          ))
        )}
      </section>
    </>
  );
}
