'use client';

import { useActionState } from 'react';
import { lierSupportAction, type Resultat } from '@/lib/supports/actions';
import type { Support } from '@/lib/supports/types';

/** Choisir, dans la bibliothèque, un support pour cette formation. */
export function ChoisirSupport({ evenement, supports }: { evenement: string; supports: Support[] }) {
  const [etat, envoyer, enCours] = useActionState<Resultat, FormData>(lierSupportAction.bind(null, evenement), {});
  return (
    <form action={envoyer} className="ajout-equipe">
      <label className="sr-only" htmlFor="support-formation">Support à ajouter</label>
      <select id="support-formation" name="support" className="champ champ-compact" defaultValue="" required>
        <option value="" disabled>Choisir dans la bibliothèque…</option>
        {supports.map((s) => <option key={s.id} value={s.id}>{s.titre}</option>)}
      </select>
      <button type="submit" className="bouton bouton-secondaire" disabled={enCours}>{enCours ? '…' : 'Ajouter'}</button>
      {etat.erreur && <p role="alert" className="erreur w-full">{etat.erreur}</p>}
    </form>
  );
}
