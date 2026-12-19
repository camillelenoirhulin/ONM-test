import './globals.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { ConfirmDelegate } from '@/components/client';

export const metadata: Metadata = {
  title: { default: 'Orchestre', template: '%s · Orchestre' },
  description: "Gestion d'orchestre : projets, disponibilités, partitions, feuilles de route, notes de frais.",
  robots: { index: false, follow: false },
  icons: { icon: '/icon.svg' },
};

export const viewport: Viewport = {
  themeColor: '#7a1f3d',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body>
        {children}
        <ConfirmDelegate />
      </body>
    </html>
  );
}
