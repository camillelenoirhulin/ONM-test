import type { Piece, ScoreFile } from '@prisma/client';
import { INSTRUMENTS, PUPITRES } from '@/lib/catalog';
import { updateScoreMeta } from '@/app/staff/partitions/actions';

/** Formulaire de correction d'un fichier de partition : pièce, pupitre, instrument, numéro de partie, nom éventuel. */
export function ScoreEditor({ f, pieces, back, compact = false }: { f: ScoreFile; pieces: Pick<Piece, 'id' | 'title'>[]; back: string; compact?: boolean }) {
  const body = (
    <form action={updateScoreMeta} className="form-grid" style={{ marginTop: '.5rem' }}>
      <input type="hidden" name="scoreId" value={f.id} />
      <input type="hidden" name="back" value={back} />
      <div className="field">
        <label htmlFor={`pc-${f.id}`}>Pièce</label>
        <select id={`pc-${f.id}`} name="pieceId" defaultValue={f.pieceId ?? ''}>
          <option value="">— non rattaché —</option>
          {pieces.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor={`pu-${f.id}`}>Pupitre</label>
        <select id={`pu-${f.id}`} name="pupitre" defaultValue={f.pupitre}>
          {PUPITRES.map((p) => (
            <option key={p.key} value={p.key}>
              {p.label}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor={`in-${f.id}`}>Instrument</label>
        <select id={`in-${f.id}`} name="instrumentKey" defaultValue={f.instrumentKey ?? ''}>
          <option value="">—</option>
          {INSTRUMENTS.map((i) => (
            <option key={i.key} value={i.key}>
              {i.label}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor={`nu-${f.id}`}>N° de partie</label>
        <input id={`nu-${f.id}`} name="partNumber" type="number" min={1} max={99} defaultValue={f.partNumber ?? ''} />
      </div>
      <div className="field">
        <label htmlFor={`pl-${f.id}`}>Libellé</label>
        <input id={`pl-${f.id}`} name="partLabel" type="text" defaultValue={f.partLabel} />
      </div>
      <div className="field">
        <label htmlFor={`ph-${f.id}`}>Prénom ou rôle sur la partie</label>
        <input id={`ph-${f.id}`} name="personHint" type="text" defaultValue={f.personHint ?? ''} />
      </div>
      <div className="field" style={{ alignSelf: 'end' }}>
        <button className="btn sm primary" type="submit">
          Enregistrer
        </button>
      </div>
    </form>
  );
  if (compact) return body;
  return (
    <details>
      <summary className="small">Modifier</summary>
      {body}
    </details>
  );
}
