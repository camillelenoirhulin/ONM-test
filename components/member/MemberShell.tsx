import type { ReactNode } from 'react';
import Link from 'next/link';
import type { MemberCtx } from '@/lib/member';
import { FeedbackLink } from '@/components/FeedbackLink';
import { SwRegister } from '@/components/client';
import { MemberNav } from './MemberNav';

/** Coque de l'espace musicien·ne, commune au lien personnel (/m/<jeton>) et à /espace (staff-musicien·ne). */
export function MemberShell({ ctx, children }: { ctx: MemberCtx; children: ReactNode }) {
  return (
    <div className="mshell">
      {ctx.token === null && ctx.person.isStaff && (
        // F-MEM-04 : une seule identité, deux vues
        <div className="view-switch no-print" aria-label="Changer de vue" style={{ marginBottom: '.8rem' }}>
          <Link href="/staff">Espace staff</Link>
          <span aria-current="true">Mon espace musicien·ne</span>
        </div>
      )}
      <main id="contenu">{children}</main>
      <MemberNav base={ctx.base} />
      <FeedbackLink floating token={ctx.token} />
      <SwRegister />
    </div>
  );
}
