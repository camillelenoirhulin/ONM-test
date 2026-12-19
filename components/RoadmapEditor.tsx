'use client';
// Éditeur de feuille de route : tout l'état est un objet JSON posté dans un champ caché (nettoyé côté serveur).
import { useState, type ReactNode } from 'react';
import { PLANNING_TYPES, ROADMAP_SECTIONS, TRAVEL_MODES, planningTypeLabel, travelModeLabel } from '@/lib/roadmap-meta';
import type { RoadmapContent } from '@/lib/roadmap';

type Travel = NonNullable<RoadmapContent['travel']>[number];
type PlanLine = NonNullable<RoadmapContent['planning']>[number];
type ContactLine = NonNullable<RoadmapContent['contacts']>[number];

export interface EditorProps {
  action: (fd: FormData) => void | Promise<void>;
  initialSections: string[];
  initialContent: RoadmapContent;
  people: { id: string; name: string }[];
  book: { id: string; role: string; name: string; phone: string | null; email: string | null }[];
  published: boolean;
  version: number;
  readOnly?: boolean;
}

function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className="field" style={wide ? { gridColumn: '1 / -1' } : undefined}>
      <span>{label}</span>
      {children}
    </label>
  );
}

export function RoadmapEditor({ action, initialSections, initialContent, people, book, published, version, readOnly }: EditorProps) {
  const [sections, setSections] = useState<string[]>(initialSections);
  const [c, setC] = useState<RoadmapContent>(initialContent);
  const on = (k: string) => sections.includes(k);

  function patch<K extends keyof RoadmapContent>(key: K, value: Partial<NonNullable<RoadmapContent[K]>>) {
    setC((prev) => ({ ...prev, [key]: { ...(prev[key] as object | undefined), ...(value as object) } }));
  }
  function listSet<K extends 'contacts' | 'travel' | 'planning'>(key: K, fn: (l: NonNullable<RoadmapContent[K]>) => NonNullable<RoadmapContent[K]>) {
    setC((prev) => ({ ...prev, [key]: fn((prev[key] ?? []) as NonNullable<RoadmapContent[K]>) }));
  }
  const upd = <K extends 'contacts' | 'travel' | 'planning'>(key: K, i: number, p: Partial<NonNullable<RoadmapContent[K]>[number]>) =>
    listSet(key, (l) => (l as object[]).map((x, j) => (j === i ? { ...x, ...p } : x)) as NonNullable<RoadmapContent[K]>);
  const del = <K extends 'contacts' | 'travel' | 'planning'>(key: K, i: number) => listSet(key, (l) => (l as object[]).filter((_, j) => j !== i) as NonNullable<RoadmapContent[K]>);

  const g = c.general ?? {};
  const v = c.venue ?? {};
  const h = c.hotel ?? {};
  const p = c.partitions ?? {};
  const n = c.notes ?? {};

  return (
    <form action={action}>
      <input type="hidden" name="content" value={JSON.stringify(c)} />
      {sections.map((s) => (
        <input key={s} type="hidden" name="sections" value={s} />
      ))}

      <fieldset disabled={readOnly} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <section className="card">
          <h2>Rubriques à inclure</h2>
          <div className="row" role="group" aria-label="Rubriques">
            {ROADMAP_SECTIONS.map((s) => (
              <label key={s.key} className="check">
                <input type="checkbox" checked={on(s.key)} onChange={(e) => setSections((prev) => (e.target.checked ? [...prev, s.key] : prev.filter((x) => x !== s.key)))} /> {s.label}
              </label>
            ))}
          </div>
          <p className="small muted">Seules les rubriques cochées sont visibles des musicien·ne·s. Les trajets individuels ne sont montrés qu’à la personne concernée ; les notes du staff ne sont jamais diffusées.</p>
        </section>

        {on('general') && (
          <section className="card">
            <h2>Informations générales</h2>
            <div className="form-grid">
              <Field label="Artiste / projet">
                <input value={g.artist ?? ''} onChange={(e) => patch('general', { artist: e.target.value })} />
              </Field>
              <Field label="Nature de la date">
                <input value={g.nature ?? ''} onChange={(e) => patch('general', { nature: e.target.value })} />
              </Field>
              <Field label="Lien du logo (https://…)">
                <input type="url" value={g.logoUrl ?? ''} onChange={(e) => patch('general', { logoUrl: e.target.value })} />
              </Field>
            </div>
          </section>
        )}

        {on('contacts') && (
          <section className="card">
            <h2>Contacts de production</h2>
            {(c.contacts ?? []).map((ct: ContactLine, i) => (
              <div key={i} className="form-grid" style={{ alignItems: 'end' }}>
                <Field label="Fonction">
                  <input value={ct.role} onChange={(e) => upd('contacts', i, { role: e.target.value })} />
                </Field>
                <Field label="Nom">
                  <input value={ct.name} onChange={(e) => upd('contacts', i, { name: e.target.value })} />
                </Field>
                <Field label="Téléphone">
                  <input type="tel" value={ct.phone ?? ''} onChange={(e) => upd('contacts', i, { phone: e.target.value })} />
                </Field>
                <Field label="E-mail">
                  <input type="email" value={ct.email ?? ''} onChange={(e) => upd('contacts', i, { email: e.target.value })} />
                </Field>
                <button type="button" className="btn ghost sm" onClick={() => del('contacts', i)}>
                  Retirer
                </button>
              </div>
            ))}
            <div className="row">
              <button type="button" className="btn sm" onClick={() => listSet('contacts', (l) => [...l, { role: '', name: '' }])}>
                + Contact
              </button>
              {book.length > 0 && (
                <select
                  aria-label="Ajouter depuis le carnet"
                  value=""
                  onChange={(e) => {
                    const b = book.find((x) => x.id === e.target.value);
                    if (b) listSet('contacts', (l) => [...l, { role: b.role, name: b.name, phone: b.phone ?? undefined, email: b.email ?? undefined }]);
                  }}
                >
                  <option value="">+ Depuis le carnet…</option>
                  {book.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.role} — {b.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </section>
        )}

        {on('travel') && (
          <section className="card">
            <h2>Voyage</h2>
            <p className="small muted">Laisse « Tout le monde » pour un trajet collectif (car, camion…).</p>
            {(c.travel ?? []).map((t: Travel, i) => (
              <fieldset key={i} className="card" style={{ background: '#fbfaf6' }}>
                <div className="form-grid">
                  <Field label="Voyageur·euse">
                    <select
                      value={t.personId ?? ''}
                      onChange={(e) => {
                        const person = people.find((x) => x.id === e.target.value);
                        upd('travel', i, { personId: e.target.value || undefined, name: person?.name ?? '' });
                      }}
                    >
                      <option value="">Tout le monde</option>
                      {people.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Sens">
                    <select value={t.direction} onChange={(e) => upd('travel', i, { direction: e.target.value as Travel['direction'] })}>
                      <option value="ALLER">Aller</option>
                      <option value="RETOUR">Retour</option>
                    </select>
                  </Field>
                  <Field label="Mode">
                    <select value={t.mode} onChange={(e) => upd('travel', i, { mode: e.target.value })}>
                      {TRAVEL_MODES.map((m) => (
                        <option key={m} value={m}>
                          {travelModeLabel[m]}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="N° de train / vol">
                    <input value={t.trainNo ?? ''} onChange={(e) => upd('travel', i, { trainNo: e.target.value })} />
                  </Field>
                  <Field label="De">
                    <input value={t.from ?? ''} onChange={(e) => upd('travel', i, { from: e.target.value })} />
                  </Field>
                  <Field label="Départ (jour et heure)">
                    <input value={t.departure ?? ''} onChange={(e) => upd('travel', i, { departure: e.target.value })} placeholder="ven. 08:42" />
                  </Field>
                  <Field label="À">
                    <input value={t.to ?? ''} onChange={(e) => upd('travel', i, { to: e.target.value })} />
                  </Field>
                  <Field label="Arrivée (jour et heure)">
                    <input value={t.arrival ?? ''} onChange={(e) => upd('travel', i, { arrival: e.target.value })} />
                  </Field>
                  <Field label="Voiture / place">
                    <input value={t.seat ?? ''} onChange={(e) => upd('travel', i, { seat: e.target.value })} />
                  </Field>
                  <Field label="Lien du billet (https://…)">
                    <input type="url" value={t.ticketUrl ?? ''} onChange={(e) => upd('travel', i, { ticketUrl: e.target.value })} />
                  </Field>
                </div>
                <button type="button" className="btn ghost sm" onClick={() => del('travel', i)}>
                  Retirer ce trajet
                </button>
              </fieldset>
            ))}
            <button type="button" className="btn sm" onClick={() => listSet('travel', (l) => [...l, { name: '', direction: 'ALLER', mode: 'TRAIN' }])}>
              + Trajet
            </button>
          </section>
        )}

        {on('planning') && (
          <section className="card">
            <h2>Planning du jour</h2>
            {(c.planning ?? []).map((l: PlanLine, i) => (
              <div key={i} className="form-grid" style={{ alignItems: 'end' }}>
                <Field label="Heure">
                  <input type="time" value={l.time} onChange={(e) => upd('planning', i, { time: e.target.value })} />
                </Field>
                <Field label="Événement">
                  <input value={l.event} onChange={(e) => upd('planning', i, { event: e.target.value })} />
                </Field>
                <Field label="Type">
                  <select value={l.type ?? 'AUTRE'} onChange={(e) => upd('planning', i, { type: e.target.value })}>
                    {PLANNING_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {planningTypeLabel[t]}
                      </option>
                    ))}
                  </select>
                </Field>
                <label className="check">
                  <input type="checkbox" checked={!!l.key} onChange={(e) => upd('planning', i, { key: e.target.checked })} /> Moment clé
                </label>
                <button type="button" className="btn ghost sm" onClick={() => del('planning', i)}>
                  Retirer
                </button>
              </div>
            ))}
            <div className="row">
              <button type="button" className="btn sm" onClick={() => listSet('planning', (l) => [...l, { time: '', event: '', type: 'AUTRE' }])}>
                + Ligne
              </button>
              <button
                type="button"
                className="btn ghost sm"
                onClick={() => listSet('planning', (l) => [...l].sort((a, b) => a.time.localeCompare(b.time)))}
              >
                Trier par heure
              </button>
            </div>
          </section>
        )}

        {on('venue') && (
          <section className="card">
            <h2>Lieu</h2>
            <div className="form-grid">
              <Field label="Nom de la salle">
                <input value={v.name ?? ''} onChange={(e) => patch('venue', { name: e.target.value })} />
              </Field>
              <Field label="Adresse">
                <input value={v.address ?? ''} onChange={(e) => patch('venue', { address: e.target.value })} />
              </Field>
              <Field label="Jauge">
                <input value={v.capacity ?? ''} onChange={(e) => patch('venue', { capacity: e.target.value })} />
              </Field>
              <Field label="Billets vendus">
                <input value={v.ticketsSold ?? ''} onChange={(e) => patch('venue', { ticketsSold: e.target.value })} />
              </Field>
            </div>
          </section>
        )}

        {on('hotel') && (
          <section className="card">
            <h2>Hôtel</h2>
            <div className="form-grid">
              <Field label="Type d’hébergement">
                <input value={h.kind ?? ''} onChange={(e) => patch('hotel', { kind: e.target.value })} placeholder="Hôtel, gîte, chez l’habitant…" />
              </Field>
              <Field label="Nom">
                <input value={h.name ?? ''} onChange={(e) => patch('hotel', { name: e.target.value })} />
              </Field>
              <Field label="Adresse">
                <input value={h.address ?? ''} onChange={(e) => patch('hotel', { address: e.target.value })} />
              </Field>
              <Field label="Téléphone de la réception">
                <input type="tel" value={h.phone ?? ''} onChange={(e) => patch('hotel', { phone: e.target.value })} />
              </Field>
              <Field label="Arrivée (check-in)">
                <input value={h.checkin ?? ''} onChange={(e) => patch('hotel', { checkin: e.target.value })} />
              </Field>
              <Field label="Départ (check-out)">
                <input value={h.checkout ?? ''} onChange={(e) => patch('hotel', { checkout: e.target.value })} />
              </Field>
              <Field label="Petit-déjeuner">
                <input value={h.breakfast ?? ''} onChange={(e) => patch('hotel', { breakfast: e.target.value })} />
              </Field>
              <Field label="Lien du plan (https://…)">
                <input type="url" value={h.mapUrl ?? ''} onChange={(e) => patch('hotel', { mapUrl: e.target.value })} />
              </Field>
            </div>
          </section>
        )}

        {on('partitions') && (
          <section className="card">
            <h2>Partitions</h2>
            <div className="form-grid">
              <Field label="Message aux musicien·ne·s" wide>
                <textarea value={p.note ?? ''} onChange={(e) => patch('partitions', { note: e.target.value })} />
              </Field>
              <Field label="Lien externe (https://…)">
                <input type="url" value={p.externalUrl ?? ''} onChange={(e) => patch('partitions', { externalUrl: e.target.value })} />
              </Field>
            </div>
          </section>
        )}

        {on('notes') && (
          <section className="card">
            <h2>Notes</h2>
            <div className="form-grid">
              <Field label="Visibles de tou·te·s les musicien·ne·s" wide>
                <textarea value={n.public ?? ''} onChange={(e) => patch('notes', { public: e.target.value })} />
              </Field>
              <Field label="Notes du staff (jamais diffusées)" wide>
                <textarea value={n.staff ?? ''} onChange={(e) => patch('notes', { staff: e.target.value })} />
              </Field>
            </div>
          </section>
        )}
      </fieldset>

      {!readOnly && (
        <div className="card row no-print" style={{ position: 'sticky', bottom: 0, background: '#fff' }}>
          <button className="btn" type="submit" name="op" value="save">
            Enregistrer {published ? '(sans notifier)' : 'le brouillon'}
          </button>
          <button className="btn primary" type="submit" name="op" value="publish">
            {published ? `Publier à nouveau (v${version + 1})` : 'Publier et prévenir les personnes affectées'}
          </button>
          <label className="check">
            <input type="checkbox" name="email" /> envoyer aussi un e-mail
          </label>
          {published && (
            <button className="btn ghost" type="submit" name="op" value="unpublish">
              Dépublier
            </button>
          )}
        </div>
      )}
    </form>
  );
}
