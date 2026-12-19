import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    // Les modules testés n'ouvrent jamais de connexion : ces valeurs évitent seulement les erreurs de configuration.
    env: { DATABASE_URL: 'file:./test.db', APP_SECRET: 'test-secret-only-for-vitest-0123456789' },
  },
});
