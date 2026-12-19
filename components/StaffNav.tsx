'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export interface NavItem {
  href: string;
  label: string;
  sep?: boolean;
}

export function StaffNav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Navigation principale">
      {items.map((it) =>
        it.sep ? (
          <div key={it.href} className="sep" role="separator" />
        ) : (
          <Link key={it.href} href={it.href} aria-current={it.href === '/staff' ? (path === '/staff' ? 'page' : undefined) : path.startsWith(it.href) ? 'page' : undefined}>
            {it.label}
          </Link>
        ),
      )}
    </nav>
  );
}
