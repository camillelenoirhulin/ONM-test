import type { ReactNode } from 'react';
import { PERSON_STATES, statusCss, statusLabel, type PersonState } from '@/lib/catalog';

export type SP = Promise<Record<string, string | string[] | undefined>>;

export function pick(sp: Record<string, string | string[] | undefined>, key: string): string | undefined {
  const v = sp[key];
  return Array.isArray(v) ? v[0] : v;
}

export function Flash({ sp }: { sp: Record<string, string | string[] | undefined> }) {
  const ok = pick(sp, 'ok');
  const err = pick(sp, 'err');
  return (
    <>
      {ok && (
        <div className="flash ok" role="status">
          {ok}
        </div>
      )}
      {err && (
        <div className="flash err" role="alert">
          {err}
        </div>
      )}
    </>
  );
}

export function PageHeader({ title, sub, actions }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="row between" style={{ marginBottom: '1rem' }}>
      <div>
        <h1>{title}</h1>
        {sub && <p className="muted">{sub}</p>}
      </div>
      {actions && <div className="row no-print">{actions}</div>}
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  return <span className={`badge ${statusCss(status)}`}>{statusLabel(status)}</span>;
}

export function StateBadge({ state }: { state: PersonState }) {
  const s = PERSON_STATES[state];
  return <span className={`badge ${s.css}`}>{s.label}</span>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

export function Stat({ n, label, alert, href }: { n: ReactNode; label: string; alert?: boolean; href?: string }) {
  const inner = (
    <div className={`stat${alert ? ' alert' : ''}`}>
      <div className="n">{n}</div>
      <div className="l">{label}</div>
    </div>
  );
  return href ? (
    <a href={href} style={{ textDecoration: 'none', color: 'inherit' }}>
      {inner}
    </a>
  ) : (
    inner
  );
}

/** Champ caché portant le jeton du lien personnel (les actions de l'espace musicien·ne en ont besoin). */
export function TokenField({ token }: { token: string | null }) {
  return token ? <input type="hidden" name="token" value={token} /> : null;
}
