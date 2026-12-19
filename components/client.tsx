'use client';
// Petits composants interactifs. Tout le reste de l'application est rendu côté serveur.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';

/** Rafraîchit la page (données serveur) à intervalle régulier, en pause quand l'onglet est caché. */
export function AutoRefresh({ seconds = 8 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh();
    }, seconds * 1000);
    return () => clearInterval(id);
  }, [router, seconds]);
  return null;
}

/** Confirmation générique : tout bouton portant `data-confirm="…"` demande confirmation avant d'envoyer. */
export function ConfirmDelegate() {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const el = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-confirm]');
      if (el && !window.confirm(el.dataset.confirm ?? 'Confirmer ?')) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);
  return null;
}

/** Bouton de soumission avec confirmation. */
export function ConfirmSubmit({ message, children, className }: { message: string; children: ReactNode; className?: string }) {
  return (
    <button
      type="submit"
      className={className ?? 'btn danger sm'}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}

/** Indicateur de progression d'une tâche de fond (F-PAR-02). On peut quitter la page : le traitement continue. */
export function JobProgress({ jobId, label }: { jobId: string; label?: string }) {
  const router = useRouter();
  const [state, setState] = useState<{ status: string; progress: number; message?: string | null }>({ status: 'QUEUED', progress: 0 });
  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const r = await fetch(`/api/jobs/${jobId}`, { cache: 'no-store' });
        if (r.ok) {
          const j = await r.json();
          if (stop) return;
          setState(j);
          if (j.status === 'DONE' || j.status === 'FAILED') {
            router.refresh();
            return;
          }
        }
      } catch {
        /* réseau : on réessaie */
      }
      timer = setTimeout(poll, 1500);
    };
    poll();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [jobId, router]);
  if (state.status === 'FAILED') return <span className="badge err">Échec : {state.message}</span>;
  if (state.status === 'DONE') return <span className="badge ok">Terminé</span>;
  return (
    <div role="status" aria-live="polite">
      <div className="small muted">
        {label ?? 'Traitement en cours'} — {state.progress} %{state.message ? ` · ${state.message}` : ''}
      </div>
      <div className="progress" aria-hidden="true">
        <div style={{ width: `${state.progress}%` }} />
      </div>
    </div>
  );
}

/** Zone de glisser-déposer pour des fichiers (F-PAR-01). Fonctionne aussi comme un champ fichier classique. */
export function Dropzone({ name, accept, multiple = true, children }: { name: string; accept?: string; multiple?: boolean; children?: ReactNode }) {
  const ref = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [names, setNames] = useState<string[]>([]);
  return (
    <div
      className={`dropzone${over ? ' over' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (ref.current && e.dataTransfer.files.length) {
          ref.current.files = e.dataTransfer.files;
          setNames(Array.from(e.dataTransfer.files).map((f) => f.name));
        }
      }}
    >
      <p>{children ?? 'Glisse tes fichiers ici, ou choisis-les :'}</p>
      <input ref={ref} type="file" name={name} accept={accept} multiple={multiple} onChange={(e) => setNames(Array.from(e.target.files ?? []).map((f) => f.name))} />
      {names.length > 0 && (
        <p className="small muted">
          {names.length} fichier{names.length > 1 ? 's' : ''} : {names.slice(0, 5).join(', ')}
          {names.length > 5 ? '…' : ''}
        </p>
      )}
    </div>
  );
}

/** Enregistre le service worker de l'espace musicien·ne (PWA, consultation hors ligne). */
export function SwRegister() {
  useEffect(() => {
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
    }
  }, []);
  return null;
}

/** Bouton « copier » (lien personnel, par exemple). */
export function CopyButton({ text, label = 'Copier' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn sm"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      {done ? 'Copié ✓' : label}
    </button>
  );
}
