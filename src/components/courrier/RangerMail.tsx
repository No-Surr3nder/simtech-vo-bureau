'use client';

import { useId } from 'react';
import { useFormulaire } from '@/components/useFormulaire';
import { rangerMailAction, type Resultat } from '@/lib/courrier/actions';

/** Ranger la conversation dans un dossier : ses mails apparaissent dans le fil du dossier. */
export function RangerMail({ id, dossier, dossiers, partager = false }: { id: string; dossier: string | null; dossiers: { id: string; titre: string; client: string | null }[]; partager?: boolean }) {
  const [etat, envoyer, enCours] = useFormulaire<Resultat>(rangerMailAction.bind(null, id), {});
  const champ = useId();
  return (
    <form onSubmit={envoyer} className="p-4">
      <label className="etiquette" htmlFor={champ}>{dossier ? 'Changer de dossier' : partager ? 'Partager dans un dossier' : 'Ranger dans un dossier'}</label>
      <div className="mt-1.5 flex gap-2">
        <select id={champ} name="dossier" className="champ min-w-0 flex-1" defaultValue={dossier ?? ''} key={dossier ?? 'aucun'}>
          <option value="" disabled>Choisis…</option>
          {dossiers.map((d) => <option key={d.id} value={d.id}>{d.client ? `${d.client} · ${d.titre}` : d.titre}</option>)}
          {dossier && <option value="aucun">{partager ? 'Ne plus le partager' : 'Le retirer du dossier'}</option>}
        </select>
        <button type="submit" className="bouton bouton-secondaire bouton-petit" disabled={enCours}>{enCours ? '…' : partager ? 'Partager' : 'Ranger'}</button>
      </div>
      {etat.erreur && <p className="erreur mt-2" role="alert">{etat.erreur}</p>}
      <p className="aide">{partager ? 'Cette conversation seulement, et ses prochains mails.' : 'Toute la conversation suit, et les prochains mails aussi.'}</p>
    </form>
  );
}
