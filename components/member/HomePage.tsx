import Link from 'next/link';
import { db } from '@/lib/db';
import { myDates, todoItems } from '@/lib/member-data';
import { resolveHref } from '@/lib/notify';
import { fmtDateTime, usualFirst } from '@/lib/utils';
import { Flash } from '@/components/ui';
import { markNotificationsRead } from '@/app/member-actions';
import { AnswerRow, DateCard, Hidden } from './parts';
import type { MemberPageProps } from './route';

export async function HomePage({ ctx, sp }: MemberPageProps) {
  const p = ctx.person;
  const [todo, dates, notifs, membership] = await Promise.all([
    todoItems(p),
    myDates(p),
    db.notification.findMany({ where: { personId: p.id }, orderBy: { createdAt: 'desc' }, take: 8 }),
    db.membership.findFirst({ where: { personId: p.id, effectiveFrom: { lte: new Date() } }, orderBy: { effectiveFrom: 'desc' } }),
  ]);
  const toAnswer = dates.filter((d) => d.availability && !d.assignment && (d.state === 'EN_ATTENTE' || d.state === 'A_CONFIRMER'));
  const mine = dates.filter((d) => d.assignment).slice(0, 3);
  const unread = notifs.filter((n) => !n.readAt);

  return (
    <>
      <header className="mhead">
        <h1>Bonjour {usualFirst(p)} 👋</h1>
        <p className="muted">Ton espace d’orchestre. Rien à installer : ce lien suffit.</p>
      </header>
      <Flash sp={sp} />

      {todo.length > 0 ? (
        <section aria-label="Il reste quelque chose à faire">
          <h2>Il reste quelque chose à faire</h2>
          {todo.map((t, i) => (
            <Link key={i} href={`${ctx.base}${t.href}`} className="card todo" style={{ display: 'block', textDecoration: 'none', color: 'inherit' }}>
              {t.text} →
            </Link>
          ))}
        </section>
      ) : (
        <p className="card">✅ Tout est à jour. Merci !</p>
      )}

      {toAnswer.length > 0 && (
        <section aria-label="Mes disponibilités">
          <h2>Mes disponibilités</h2>
          <p className="small muted">Un seul geste par date. Tu pourras changer d’avis tant que l’équipe n’a pas fixé ta place.</p>
          {toAnswer.slice(0, 4).map((d) => (
            <article key={d.date.id} className="card">
              <strong>
                {new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(d.date.date)}
                {d.date.startTime ? ` · ${d.date.startTime}` : ''}
              </strong>
              <p className="small muted" style={{ margin: '.1rem 0' }}>
                {d.date.project.name}
                {d.date.city ? ` · ${d.date.city}` : ''}
              </p>
              <AnswerRow ctx={ctx} dateId={d.date.id} current={d.availability?.answer ?? null} next="/" />
            </article>
          ))}
          {toAnswer.length > 4 && <Link href={`${ctx.base}/dates`}>Voir les {toAnswer.length - 4} autres →</Link>}
        </section>
      )}

      {mine.length > 0 && (
        <section aria-label="Mes prochaines dates">
          <h2>Mes prochaines dates</h2>
          {mine.map((d) => (
            <DateCard key={d.date.id} ctx={ctx} d={d} next="/" />
          ))}
          <Link href={`${ctx.base}/dates`}>Toutes mes dates →</Link>
        </section>
      )}

      <section aria-label="Raccourcis">
        <h2>Raccourcis</h2>
        <div className="grid cols-2">
          <Link className="card" href={`${ctx.base}/annonces`}>
            📣 Annonces
          </Link>
          <Link className="card" href={`${ctx.base}/frais`}>
            🧾 Mes notes de frais
          </Link>
          {p.musicianRole === 'CHEF_PUPITRE' && (
            <Link className="card" href={`${ctx.base}/pupitre`}>
              🎻 Mon pupitre
            </Link>
          )}
        </div>
      </section>

      {notifs.length > 0 && (
        <section aria-label="Nouveautés">
          <div className="row between">
            <h2>Nouveautés</h2>
            {unread.length > 0 && (
              <form action={markNotificationsRead}>
                <Hidden ctx={ctx} />
                <button className="btn ghost sm" type="submit">
                  Tout marquer comme lu
                </button>
              </form>
            )}
          </div>
          {notifs.map((n) => (
            <Link key={n.id} href={resolveHref(ctx.base, n.href)} className="card" style={{ display: 'block', textDecoration: 'none', color: 'inherit', fontWeight: n.readAt ? 400 : 600 }}>
              {n.title}
              <span className="small muted" style={{ display: 'block', fontWeight: 400 }}>
                {fmtDateTime(n.createdAt)}
              </span>
            </Link>
          ))}
        </section>
      )}

      <section aria-label="Mon dossier">
        <h2>Mon dossier</h2>
        <div className="card">
          <p>
            Statut :{' '}
            {membership ? <strong>{membership.status === 'ADHERENT' ? 'Adhérent·e' : 'Non adhérent·e'}</strong> : <span className="muted">non renseigné</span>}
          </p>
          <p>
            RIB : {p.ribKey ? <strong>déposé</strong> : <span className="muted">non déposé</span>} · Droit à l’image : {p.imageRightsAt ? <strong>accordé</strong> : <span className="muted">non renseigné</span>}
          </p>
          <Link href={`${ctx.base}/infos`}>Modifier mes informations →</Link>
        </div>
      </section>

      <section aria-label="Installer l’application">
        <details className="card">
          <summary>📲 Ajouter à l’écran d’accueil</summary>
          <p className="small">
            <strong>iPhone / iPad (Safari)</strong> : bouton Partager, puis « Sur l’écran d’accueil ».
            <br />
            <strong>Android (Chrome)</strong> : menu ⋮, puis « Installer l’application » ou « Ajouter à l’écran d’accueil ».
          </p>
          <p className="small muted">Ton lien personnel donne accès à tes données : ne le transfère à personne. En cas de perte, demande-en un nouveau à l’équipe.</p>
        </details>
      </section>
    </>
  );
}
