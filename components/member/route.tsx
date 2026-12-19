// Fabrique de routes de l'espace musicien·ne : une même page sert /m/<jeton>/… (lien personnel) et /espace/… (session staff).
import type { ReactNode } from 'react';
import { requireMemberCtx, type MemberCtx } from '@/lib/member';

export type SearchParams = Record<string, string | string[] | undefined>;

export interface MemberPageProps {
  ctx: MemberCtx;
  sp: SearchParams;
  params: Record<string, string>;
}
type MemberPage = (props: MemberPageProps) => Promise<ReactNode> | ReactNode;

/** Route /m/[token]/… */
export function tokenPage(Comp: MemberPage) {
  return async function Page({ params, searchParams }: { params: Promise<Record<string, string>>; searchParams: Promise<SearchParams> }) {
    const { token, ...rest } = await params;
    const ctx = await requireMemberCtx(token);
    const el = await Comp({ ctx, sp: await searchParams, params: rest });
    return <>{el}</>;
  };
}

/** Route /espace/… */
export function sessionPage(Comp: MemberPage) {
  return async function Page({ params, searchParams }: { params: Promise<Record<string, string>>; searchParams: Promise<SearchParams> }) {
    const rest = await params;
    const ctx = await requireMemberCtx(null);
    const el = await Comp({ ctx, sp: await searchParams, params: rest });
    return <>{el}</>;
  };
}
