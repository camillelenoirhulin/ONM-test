import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { currentPerson } from '@/lib/auth';
import { Flash, type SP } from '@/components/ui';
import { loginAction } from './actions';

export const metadata: Metadata = { title: 'Connexion' };

export default async function Page({ searchParams }: { searchParams: SP }) {
  if (await currentPerson()) redirect('/staff');
  const sp = await searchParams;
  return (
    <main className="auth">
      <div className="card">
        <h1>Connexion</h1>
        <p className="muted">Réservée à l’administrateur et au staff. Les musicien·ne·s utilisent leur lien personnel reçu par e-mail.</p>
        <Flash sp={sp} />
        <form action={loginAction}>
          <div className="field">
            <label htmlFor="email">Adresse e-mail</label>
            <input id="email" name="email" type="email" autoComplete="username" required autoFocus />
          </div>
          <div className="field">
            <label htmlFor="password">Mot de passe</label>
            <input id="password" name="password" type="password" autoComplete="current-password" required />
          </div>
          <button className="btn primary" type="submit">
            Se connecter
          </button>
        </form>
      </div>
    </main>
  );
}
