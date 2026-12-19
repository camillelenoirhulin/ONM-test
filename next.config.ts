import type { NextConfig } from 'next';

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Referrer-Policy', value: 'no-referrer' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

const config: NextConfig = {
  poweredByHeader: false,
  eslint: { ignoreDuringBuilds: true },
  serverExternalPackages: ['nodemailer'],
  experimental: {
    // dépôt de partitions en vrac (PDF) : on autorise de gros envois
    serverActions: { bodySizeLimit: '80mb' },
  },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      // F-MEM-10 : les pages à lien personnel sont exclues des moteurs de recherche
      {
        source: '/m/:path*',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' }],
      },
      {
        source: '/(staff|espace|api)/:path*',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
    ];
  },
};

export default config;
