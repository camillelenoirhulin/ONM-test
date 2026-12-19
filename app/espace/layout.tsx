import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import { requireMemberCtx } from '@/lib/member';
import { MemberShell } from '@/components/member/MemberShell';

export const metadata: Metadata = { title: 'Mon espace', manifest: '/espace/manifest.webmanifest' };

export default async function Layout({ children }: { children: ReactNode }) {
  const ctx = await requireMemberCtx(null);
  return <MemberShell ctx={ctx}>{children}</MemberShell>;
}
