import { sendFeedback } from '@/app/feedback-actions';

/** Bouton « Un retour ? » (F-STA-06) : un commentaire à l'équipe produit, sans quitter la page. */
export function FeedbackLink({ floating = false, token = null }: { floating?: boolean; token?: string | null }) {
  return (
    <details className={floating ? 'fab-details' : 'feedback'} style={floating ? { position: 'fixed', right: '.9rem', bottom: '5rem', zIndex: 25 } : undefined}>
      <summary className={floating ? 'fab' : 'btn sm'} style={{ listStyle: 'none' }}>
        Un retour ?
      </summary>
      <form
        action={sendFeedback}
        className="card"
        style={{ position: 'absolute', right: 0, bottom: floating ? '2.6rem' : undefined, width: 'min(320px, 90vw)', zIndex: 30 }}
      >
        {token && <input type="hidden" name="token" value={token} />}
        <label htmlFor={floating ? 'fb-m' : 'fb-s'}>Ton commentaire pour l’équipe</label>
        <textarea id={floating ? 'fb-m' : 'fb-s'} name="message" required maxLength={2000} />
        <button className="btn primary sm" type="submit" style={{ marginTop: '.5rem' }}>
          Envoyer
        </button>
      </form>
    </details>
  );
}
