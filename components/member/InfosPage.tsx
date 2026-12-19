import { db } from '@/lib/db';
import { instrumentLabel } from '@/lib/catalog';
import { fmtDay, fullName, splitCsv } from '@/lib/utils';
import { Flash } from '@/components/ui';
import { deleteRib, requestMyArchive, updateProfile, uploadRib } from '@/app/member-actions';
import { ConfirmSubmit } from '@/components/client';
import { Hidden } from './parts';
import type { MemberPageProps } from './route';

export async function InfosPage({ ctx, sp }: MemberPageProps) {
  const p = ctx.person;
  const [ens, pending] = await Promise.all([
    db.ensemble.findUnique({ where: { id: p.ensembleId } }),
    db.archiveRequest.findFirst({ where: { personId: p.id, status: 'PENDING' } }),
  ]);
  return (
    <>
      <header className="mhead">
        <h1>Mes informations</h1>
        <p className="muted">
          {fullName(p)} · {splitCsv(p.instruments).map(instrumentLabel).join(', ') || 'instrument non renseigné'}
        </p>
      </header>
      <Flash sp={sp} />

      <form action={updateProfile} className="card">
        <Hidden ctx={ctx} />
        <h2 style={{ marginTop: 0 }}>Coordonnées</h2>
        <div className="field">
          <label htmlFor="email">E-mail</label>
          <input id="email" name="email" type="email" defaultValue={p.email ?? ''} autoComplete="email" />
        </div>
        <div className="field">
          <label htmlFor="phone">Téléphone</label>
          <input id="phone" name="phone" type="tel" defaultValue={p.phone ?? ''} autoComplete="tel" />
        </div>
        <div className="field">
          <label htmlFor="address">Adresse postale</label>
          <textarea id="address" name="address" defaultValue={p.address ?? ''} rows={2} autoComplete="street-address" />
        </div>
        <h2>Pour les déplacements</h2>
        <div className="field">
          <label htmlFor="dietary">Régime alimentaire, allergies</label>
          <input id="dietary" name="dietary" type="text" defaultValue={p.dietary ?? ''} />
        </div>
        <div className="field">
          <label htmlFor="practicalInfo">Informations pratiques (mobilité, besoins particuliers…)</label>
          <textarea id="practicalInfo" name="practicalInfo" defaultValue={p.practicalInfo ?? ''} rows={2} />
        </div>
        <div className="field">
          <label htmlFor="background">Parcours musical</label>
          <textarea id="background" name="background" defaultValue={p.background ?? ''} rows={3} />
        </div>
        <h2>Consentements</h2>
        <div className="checks" style={{ flexDirection: 'column' }}>
          <label>
            <input type="checkbox" name="gdpr" defaultChecked={!!p.gdprConsentAt} /> J’accepte que l’ensemble conserve ces informations pour organiser ses activités (RGPD)
            {p.gdprConsentAt ? <span className="small muted"> — depuis le {fmtDay(p.gdprConsentAt)}</span> : null}
          </label>
          <label>
            <input type="checkbox" name="imageRights" defaultChecked={!!p.imageRightsAt} /> J’autorise l’utilisation de mon image (photos et vidéos des concerts)
            {p.imageRightsAt ? <span className="small muted"> — depuis le {fmtDay(p.imageRightsAt)}</span> : null}
          </label>
        </div>
        <button className="btn primary" type="submit" style={{ marginTop: '.8rem' }}>
          Enregistrer
        </button>
      </form>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Mon RIB</h2>
        <p className="small muted">Pour être remboursé·e de tes frais. Le fichier est chiffré ; seule l’équipe administrative peut le consulter, et chaque consultation est tracée.</p>
        {p.ribKey ? (
          <p>
            ✅ RIB déposé le {fmtDay(p.ribUploadedAt)}.
          </p>
        ) : (
          <p className="muted">Aucun RIB déposé.</p>
        )}
        <form action={uploadRib}>
          <Hidden ctx={ctx} />
          <div className="field">
            <label htmlFor="rib">{p.ribKey ? 'Remplacer mon RIB' : 'Déposer mon RIB'} (PDF ou photo, 8 Mo max.)</label>
            <input id="rib" name="rib" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" required />
          </div>
          <button className="btn" type="submit">
            Envoyer
          </button>
        </form>
        {p.ribKey && (
          <form action={deleteRib} style={{ marginTop: '.5rem' }}>
            <Hidden ctx={ctx} />
            <ConfirmSubmit message="Supprimer ton RIB ?">Supprimer mon RIB</ConfirmSubmit>
          </form>
        )}
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Quitter l’ensemble</h2>
        {pending ? (
          <p>
            Ta demande du {fmtDay(pending.requestedAt)} est enregistrée : ton profil sera archivé au plus tard le <strong>{fmtDay(pending.dueAt)}</strong>.
          </p>
        ) : (
          <form action={requestMyArchive}>
            <Hidden ctx={ctx} />
            <p className="small">
              Ton profil sera archivé dans un délai maximal de {ens?.archiveDelayDays ?? 30} jours : ton lien personnel sera désactivé et tes données personnelles effacées. Seules tes notes de frais, justificatifs et RIB sont conservés pour la durée légale.
            </p>
            <label className="check">
              <input type="checkbox" name="confirm" /> Je souhaite quitter l’ensemble et faire archiver mon profil
            </label>
            <div>
              <button className="btn danger" type="submit" style={{ marginTop: '.5rem' }}>
                Envoyer ma demande
              </button>
            </div>
          </form>
        )}
      </section>
    </>
  );
}
