// Manifeste PWA de l'espace musicien·ne : l'application s'installe à l'écran d'accueil et s'ouvre sur l'espace de la personne.
export function manifest(base: string): Response {
  const body = {
    name: 'Orchestre — mon espace',
    short_name: 'Orchestre',
    description: 'Disponibilités, dates, partitions et notes de frais de ton orchestre.',
    lang: 'fr',
    start_url: base,
    scope: base + '/',
    display: 'standalone',
    background_color: '#f6f4ef',
    theme_color: '#7a1f3d',
    // Les navigateurs mobiles préfèrent des icônes PNG 192 et 512 px : à ajouter dans /public (voir README).
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
  };
  return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'private, max-age=3600', 'X-Robots-Tag': 'noindex' } });
}
