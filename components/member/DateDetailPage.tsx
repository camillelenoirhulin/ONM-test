import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { dateTypeLabel } from '@/lib/catalog';
import { forMusician, parseRoadmap, planningTypeLabel, travelModeLabel } from '@/lib/roadmap';
import { inviteQuota, signedRoadmapUrl } from '@/lib/member-data';
import { personState } from '@/lib/team';
import { fmtDayLong, fmtDuration, splitCsv } from '@/lib/utils';
import { Flash, StateBadge } from '@/components/ui';
import { addInvitation, declareAbsence, removeInvitation } from '@/app/member-actions';
import { AnswerRow, Hidden } from './parts';
import type { MemberPageProps } from './route';

export async function DateDetailPage({ ctx, sp, params }: MemberPageProps) {
  const p = ctx.person;
  const date = await db.projectDate.findFirst({
    where: { id: params.dateId, ensembleId: p.ensembleId, status: { not: 'ANNULEE' } },
    include: {
      project: true,
      roadmap: true,
      availabilities: { where: { personId: p.id } },
      assignments: { where: { personId: p.id } },
      invitations: { where: { inviterId: p.id }, orderBy: { createdAt: 'asc' } },
    },
  });
  // on ne montre une date qu'aux personnes qui la concernent (demande ou affectation)
  if (!date || (!date.availabilities[0] && !date.assignments[0])) notFound();
  const availability = date.availabilities[0] ?? null;
  const assignment = date.assignments[0] ?? null;
  const state = personState(assignment, availability);
  const here = `/dates/${date.id}`;

  const [programs, override] = await Promise.all([
    db.program.findMany({
      where: { ensembleId: p.ensembleId, hidden: false, archivedAt: null, OR: [{ dateId: date.id }, { projectId: date.projectId, dateId: null }] },
      include: { items: { include: { piece: true }, orderBy: { position: 'asc' } } },
    }),
    db.inviteQuotaOverride.findUnique({ where: { dateId_personId: { dateId: date.id, personId: p.id } } }),
  ]);
  const quota = inviteQuota({ override: override?.quota, date, project: date.project });

  // la feuille de route n'est montrée qu'aux personnes affectées, une fois publiée
  const rm = assignment && date.roadmap?.publishedAt ? parseRoadmap(date.roadmap) : null;
  const content = rm ? forMusician(rm.content, p.id) : null;
  const on = (k: string) => !!rm?.sections.includes(k);

  return (
    <>
      <header className="mhead">
        <p>
          <Link href={`${ctx.base}/dates`}>← Mes dates</Link>
        </p>
        <h1>
          {dateTypeLabel(date.type)} · {fmtDayLong(date.date)}
        </h1>
        <p className="muted">
          {date.project.name}
          {date.startTime ? ` · ${date.startTime}` : ''}
          {date.venue || date.city ? ` · ${[date.venue, date.city].filter(Boolean).join(', ')}` : ''}
        </p>
        <StateBadge state={state} />
        {(date.status === 'ETUDE' || date.status === 'OPTION') && <span className="badge gray" style={{ marginLeft: '.4rem' }}>date {date.status === 'ETUDE' ? 'à l’étude' : 'en option'} : à confirmer</span>}
      </header>
      <Flash sp={sp} />

      {availability && !assignment && (
        <section className="card">
          <h2 style={{ marginTop: 0 }}>Ta disponibilité</h2>
          <AnswerRow ctx={ctx} dateId={date.id} current={availability.answer} next={here} />
        </section>
      )}

      {date.comment && (
        <section className="card">
          <h2 style={{ marginTop: 0 }}>Informations</h2>
          <p style={{ whiteSpace: 'pre-wrap' }}>{date.comment}</p>
        </section>
      )}

      {programs.length > 0 && (
        <section className="card">
          <h2 style={{ marginTop: 0 }}>Au programme</h2>
          {programs.map((pr) => (
            <div key={pr.id}>
              {programs.length > 1 && <h3>{pr.name}</h3>}
              <ol style={{ paddingLeft: '1.2rem', margin: 0 }}>
                {pr.items.map((it) => (
                  <li key={it.id}>
                    <strong>{it.piece.title}</strong>
                    {it.piece.composer ? ` — ${it.piece.composer}` : ''}
                    {it.piece.durationSec ? <span className="muted"> ({fmtDuration(it.piece.durationSec)})</span> : null}
                    {it.piece.listenLinks &&
                      splitCsv(it.piece.listenLinks.replace(/\n/g, ',')).filter((u) => /^https?:\/\//i.test(u)).map((u, i) => (
                        <span key={u}>
                          {' · '}
                          <a href={u} target="_blank" rel="noopener noreferrer">
                            écouter{i > 0 ? ` ${i + 1}` : ''}
                          </a>
                        </span>
                      ))}
                  </li>
                ))}
              </ol>
            </div>
          ))}
          <p className="small">
            <Link href={`${ctx.base}/partitions`}>Mes partitions →</Link>
          </p>
        </section>
      )}

      {assignment && !rm && (
        <section className="card">
          <h2 style={{ marginTop: 0 }}>Feuille de route</h2>
          <p className="muted">Elle n’est pas encore publiée. Tu seras prévenu·e dès qu’elle sera disponible.</p>
        </section>
      )}

      {rm && content && (
        <section className="card" aria-label="Feuille de route">
          <div className="row between">
            <h2 style={{ marginTop: 0 }}>Feuille de route</h2>
            <a className="btn sm" href={signedRoadmapUrl(date.id, p.id)} target="_blank" rel="noreferrer">
              PDF
            </a>
          </div>
          <p className="small muted">Version {date.roadmap?.version}</p>

          {on('planning') && !!content.planning?.length && (
            <>
              <h3>Planning du jour</h3>
              <table>
                <tbody>
                  {[...content.planning].sort((a, b) => a.time.localeCompare(b.time)).map((l, i) => (
                    <tr key={i} style={l.key ? { fontWeight: 700, background: 'var(--warn-soft)' } : undefined}>
                      <td className="nowrap">{l.time}</td>
                      <td>{l.event}</td>
                      <td className="small muted">{planningTypeLabel[l.type ?? ''] ?? ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}

          {on('travel') && !!content.travel?.length && (
            <>
              <h3>Voyage</h3>
              {content.travel.map((t, i) => (
                <p key={i}>
                  <strong>{t.direction === 'ALLER' ? 'Aller' : 'Retour'}</strong> · {travelModeLabel[t.mode] ?? t.mode}
                  {t.trainNo ? ` ${t.trainNo}` : ''}
                  {!t.personId ? ' (trajet collectif)' : ''}
                  <br />
                  {[t.from, t.departure].filter(Boolean).join(' ')} → {[t.to, t.arrival].filter(Boolean).join(' ')}
                  {t.seat ? ` · place ${t.seat}` : ''}
                  {t.ticketUrl && (
                    <>
                      {' · '}
                      <a href={t.ticketUrl} target="_blank" rel="noopener noreferrer">
                        billet
                      </a>
                    </>
                  )}
                </p>
              ))}
            </>
          )}

          {on('venue') && content.venue && (content.venue.name || content.venue.address) && (
            <>
              <h3>Lieu</h3>
              <p>
                <strong>{content.venue.name}</strong>
                {content.venue.address && (
                  <>
                    <br />
                    {content.venue.address}
                  </>
                )}
              </p>
            </>
          )}

          {on('hotel') && content.hotel && (content.hotel.name || content.hotel.address) && (
            <>
              <h3>Hébergement</h3>
              <p>
                <strong>{content.hotel.name}</strong> {content.hotel.kind ? `(${content.hotel.kind})` : ''}
                {content.hotel.address && (
                  <>
                    <br />
                    {content.hotel.address}
                  </>
                )}
                {content.hotel.phone && (
                  <>
                    <br />
                    Réception : <a href={`tel:${content.hotel.phone.replace(/[^\d+]/g, '')}`}>{content.hotel.phone}</a>
                  </>
                )}
                {(content.hotel.checkin || content.hotel.checkout) && (
                  <>
                    <br />
                    Arrivée {content.hotel.checkin || '—'} · Départ {content.hotel.checkout || '—'}
                  </>
                )}
                {content.hotel.breakfast && (
                  <>
                    <br />
                    Petit-déjeuner : {content.hotel.breakfast}
                  </>
                )}
                {content.hotel.mapUrl && (
                  <>
                    <br />
                    <a href={content.hotel.mapUrl} target="_blank" rel="noopener noreferrer">
                      Voir le plan
                    </a>
                  </>
                )}
              </p>
            </>
          )}

          {on('contacts') && !!content.contacts?.length && (
            <>
              <h3>Contacts</h3>
              {content.contacts.map((c, i) => (
                <p key={i}>
                  <strong>{c.role}</strong> : {c.name}
                  {c.phone && (
                    <>
                      {' · '}
                      <a href={`tel:${c.phone.replace(/[^\d+]/g, '')}`}>{c.phone}</a>
                    </>
                  )}
                  {c.email && (
                    <>
                      {' · '}
                      <a href={`mailto:${c.email}`}>{c.email}</a>
                    </>
                  )}
                </p>
              ))}
            </>
          )}

          {on('partitions') && (content.partitions?.note || content.partitions?.externalUrl) && (
            <>
              <h3>Partitions</h3>
              {content.partitions.note && <p style={{ whiteSpace: 'pre-wrap' }}>{content.partitions.note}</p>}
              {content.partitions.externalUrl && (
                <p>
                  <a href={content.partitions.externalUrl} target="_blank" rel="noopener noreferrer">
                    Lien externe
                  </a>
                </p>
              )}
            </>
          )}

          {on('notes') && content.notes?.public && (
            <>
              <h3>Notes</h3>
              <p style={{ whiteSpace: 'pre-wrap' }}>{content.notes.public}</p>
            </>
          )}
        </section>
      )}

      {assignment && (
        <section className="card">
          <h2 style={{ marginTop: 0 }}>Un empêchement ?</h2>
          {assignment.absence && (
            <p className="badge warn">
              {assignment.absence === 'ABSENT' ? 'Absence déclarée' : 'Retard déclaré'}
              {assignment.absenceNote ? ` : ${assignment.absenceNote}` : ''}
            </p>
          )}
          <form action={declareAbsence}>
            <Hidden ctx={ctx} />
            <input type="hidden" name="dateId" value={date.id} />
            <div className="field">
              <label htmlFor="kind">Prévenir l’équipe</label>
              <select id="kind" name="kind" defaultValue={assignment.absence ?? 'ABSENT'}>
                <option value="ABSENT">Je ne pourrai pas venir</option>
                <option value="RETARD">Je serai en retard</option>
                <option value="NONE">Finalement, tout va bien (retirer)</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="note">Précision (facultatif)</label>
              <input id="note" name="note" type="text" maxLength={300} defaultValue={assignment.absenceNote ?? ''} placeholder="Train retardé, arrivée vers 14 h…" />
            </div>
            <button className="btn" type="submit">
              Envoyer à l’équipe
            </button>
          </form>
        </section>
      )}

      {assignment && quota > 0 && (
        <section className="card">
          <h2 style={{ marginTop: 0 }}>Mes invité·e·s</h2>
          <p className="small muted">
            {date.invitations.length} / {quota} invitation{quota > 1 ? 's' : ''} utilisée{date.invitations.length > 1 ? 's' : ''}. Elles sont gratuites et nominatives : tes invité·e·s seront sur la liste d’accueil.
          </p>
          {date.invitations.map((inv) => (
            <form key={inv.id} action={removeInvitation} className="row between">
              <Hidden ctx={ctx} />
              <input type="hidden" name="invitationId" value={inv.id} />
              <span>{inv.guestName}</span>
              <button className="btn ghost sm" type="submit" aria-label={`Retirer ${inv.guestName}`}>
                Retirer
              </button>
            </form>
          ))}
          {date.invitations.length < quota && (
            <form action={addInvitation} className="filters" style={{ marginTop: '.6rem' }}>
              <Hidden ctx={ctx} />
              <input type="hidden" name="dateId" value={date.id} />
              <div className="field">
                <label htmlFor="guestName">Nom de la personne invitée</label>
                <input id="guestName" name="guestName" type="text" required maxLength={120} />
              </div>
              <button className="btn" type="submit">
                Inviter
              </button>
            </form>
          )}
        </section>
      )}
    </>
  );
}
