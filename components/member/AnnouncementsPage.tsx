import { db } from '@/lib/db';
import { announcementsFor } from '@/lib/announcements';
import { fmtDateTime } from '@/lib/utils';
import { Empty, Flash } from '@/components/ui';
import type { MemberPageProps } from './route';

export async function AnnouncementsPage({ ctx, sp }: MemberPageProps) {
  const p = ctx.person;
  const list = await announcementsFor(p);
  const wasUnread = new Set(list.filter((a) => a.reads.length === 0).map((a) => a.id));
  // ouvrir la page = avoir vu les annonces (suivi de lecture, F-COM-04)
  for (const id of wasUnread) {
    await db.announcementRead.upsert({
      where: { announcementId_personId: { announcementId: id, personId: p.id } },
      create: { announcementId: id, personId: p.id },
      update: {},
    });
  }
  await db.notification.updateMany({ where: { personId: p.id, kind: 'ANNOUNCEMENT', readAt: null }, data: { readAt: new Date() } });

  return (
    <>
      <header className="mhead">
        <h1>Annonces</h1>
        <p className="muted">Les messages officiels de l’équipe.</p>
      </header>
      <Flash sp={sp} />
      {list.length === 0 ? (
        <Empty>Aucune annonce pour l’instant.</Empty>
      ) : (
        list.map((a) => (
          <article key={a.id} className={`card${wasUnread.has(a.id) ? ' todo' : ''}`}>
            <h2 style={{ marginTop: 0 }}>
              {a.title} {wasUnread.has(a.id) && <span className="pill">nouveau</span>}
            </h2>
            <p className="small muted">{fmtDateTime(a.sentAt)}</p>
            <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{a.body}</p>
          </article>
        ))
      )}
    </>
  );
}
