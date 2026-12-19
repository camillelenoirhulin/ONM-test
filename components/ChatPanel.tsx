import Link from 'next/link';
import type { Person } from '@prisma/client';
import { actorOf, can } from '@/lib/permissions';
import { listChannels, recentMessages, signedChatImageUrl, REACTIONS, MAX_MESSAGE } from '@/lib/chat';
import { fmtDateTime, usualFirst } from '@/lib/utils';
import { AutoRefresh } from '@/components/client';
import { deleteMessage, reactToMessage, sendMessage } from '@/app/chat-actions';

/**
 * Discussion partagée. `staffView` : espace staff (session, tous les canaux) ;
 * sinon espace musicien·ne (`token` = lien personnel, vide pour un·e staff-musicien·ne sous /espace).
 */
export async function ChatPanel({ person, staffView, page, token, selected }: { person: Person; staffView: boolean; page: string; token?: string | null; selected?: string }) {
  const channels = await listChannels(person, staffView);
  const current = channels.find((c) => c.id === selected) ?? channels[0];
  const messages = await recentMessages(current.id);
  const moderator = staffView && can(actorOf(person), 'announcements.write');
  const hidden = (
    <>
      <input type="hidden" name="mode" value={staffView ? 'staff' : 'member'} />
      {token ? <input type="hidden" name="token" value={token} /> : null}
      <input type="hidden" name="channelId" value={current.id} />
    </>
  );

  return (
    <div className="chat">
      <AutoRefresh seconds={8} />
      <nav className="chat-channels" aria-label="Canaux de discussion">
        {channels.map((c) => (
          <Link key={c.id} href={`${page}?c=${c.id}`} aria-current={c.id === current.id ? 'true' : undefined}>
            {c.kind === 'GENERAL' ? '💬 ' : c.kind === 'PROJECT' ? '🎼 ' : '🎻 '}
            {c.name}
          </Link>
        ))}
      </nav>

      <div className="chat-main">
        <h2>{current.name}</h2>
        <div className="chat-messages" role="log" aria-live="polite" aria-label={`Messages du canal ${current.name}`}>
          {messages.length === 0 && <p className="muted">Aucun message pour l’instant. Écris le premier !</p>}
          {messages.map((m) => {
            const mine = m.authorId === person.id;
            const counts = new Map<string, { n: number; mine: boolean }>();
            for (const r of m.reactions) {
              const e = counts.get(r.emoji) ?? { n: 0, mine: false };
              e.n++;
              if (r.personId === person.id) e.mine = true;
              counts.set(r.emoji, e);
            }
            return (
              <article key={m.id} className={`msg${mine ? ' mine' : ''}`}>
                <header>
                  <strong>{usualFirst(m.author)} {m.author.archivedAt ? '' : m.author.lastName}</strong>
                  <time dateTime={m.createdAt.toISOString()} className="small muted">
                    {' '}
                    {fmtDateTime(m.createdAt)}
                  </time>
                </header>
                {m.body && <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{m.body}</p>}
                {m.imageKey && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={signedChatImageUrl(m.id, person.id)} alt="Image partagée dans la discussion" loading="lazy" style={{ maxWidth: '100%', maxHeight: 320, borderRadius: 8 }} />
                )}
                <div className="msg-actions">
                  {REACTIONS.map((emoji) => {
                    const c = counts.get(emoji);
                    return (
                      <form key={emoji} action={reactToMessage} className="inline">
                        {hidden}
                        <input type="hidden" name="messageId" value={m.id} />
                        <input type="hidden" name="emoji" value={emoji} />
                        <button type="submit" className={`react${c?.mine ? ' on' : ''}`} aria-pressed={!!c?.mine} aria-label={`Réagir ${emoji}`}>
                          {emoji}
                          {c ? ` ${c.n}` : ''}
                        </button>
                      </form>
                    );
                  })}
                  {(mine || moderator) && (
                    <form action={deleteMessage} className="inline">
                      {hidden}
                      <input type="hidden" name="messageId" value={m.id} />
                      <button type="submit" className="react" data-confirm="Supprimer ce message ?" aria-label="Supprimer ce message">
                        🗑
                      </button>
                    </form>
                  )}
                </div>
              </article>
            );
          })}
        </div>

        <form action={sendMessage} className="chat-form">
          {hidden}
          <label htmlFor="chat-body" className="sr-only">
            Ton message
          </label>
          <textarea id="chat-body" name="body" maxLength={MAX_MESSAGE} rows={2} placeholder="Écrire un message…" />
          <div className="row">
            <label className="btn sm" htmlFor="chat-image" style={{ marginBottom: 0 }}>
              📷 Image
            </label>
            <input id="chat-image" name="image" type="file" accept="image/jpeg,image/png,image/gif,image/webp" className="sr-only" />
            <button className="btn primary sm" type="submit">
              Envoyer
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
