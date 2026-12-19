'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const ITEMS = [
  { path: '', label: 'Accueil', ic: '🏠' },
  { path: '/dates', label: 'Dates', ic: '📅' },
  { path: '/partitions', label: 'Partitions', ic: '🎼' },
  { path: '/chat', label: 'Chat', ic: '💬' },
  { path: '/infos', label: 'Mes infos', ic: '👤' },
];

/** Barre de navigation du bas (mobile d'abord). */
export function MemberNav({ base }: { base: string }) {
  const pathname = usePathname();
  return (
    <nav className="bottomnav" aria-label="Navigation principale">
      {ITEMS.map((it) => {
        const href = `${base}${it.path}`;
        const current = it.path === '' ? pathname === base : pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link key={it.path} href={href} aria-current={current ? 'page' : undefined}>
            <span className="ic" aria-hidden="true">
              {it.ic}
            </span>
            {it.label}
          </Link>
        );
      })}
    </nav>
  );
}
