import { ChatPanel } from '@/components/ChatPanel';
import { Flash, pick } from '@/components/ui';
import type { MemberPageProps } from './route';

export async function ChatPage({ ctx, sp }: MemberPageProps) {
  return (
    <>
      <header className="mhead">
        <h1>Chat</h1>
        <p className="muted">Entre musicien·ne·s et avec l’équipe. Reste bienveillant·e : l’équipe peut modérer.</p>
      </header>
      <Flash sp={sp} />
      <ChatPanel person={ctx.person} staffView={false} page={`${ctx.base}/chat`} token={ctx.token} selected={pick(sp, 'c')} />
    </>
  );
}
