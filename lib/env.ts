// Configuration d'environnement.

export function appSecret(): string {
  const s = process.env.APP_SECRET;
  if (s && s.length >= 16) return s;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('APP_SECRET manquant ou trop court (16 caractères minimum).');
  }
  return 'dev-only-insecure-secret-change-me';
}

export function appUrl(): string {
  return (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/$/, '');
}
