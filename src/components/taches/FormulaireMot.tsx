'use client';

import { useActionState } from 'react';
import { ajouterMotAction, type EtatFormulaire } from '@/lib/taches/actions';

/** « Ajouter un mot » sous le fil d'une tâche. */
export function FormulaireMot({ id }: { id: string }) {
  const [etat, envoyer, enCours] = useActionState<EtatFormulaire, FormData>(ajouterMotAction, {});
  return (
    <form action={envoyer} className="mt-3 grid gap-2">
      <input type="hidden" name="id" value={id} />
      <div className="flex gap-2">
        <input name="texte" required maxLength={1000} placeholder="Ajouter un mot pour le bureau…" aria-label="Ton mot" className="champ" autoComplete="off" />
        <button type="submit" className="bouton bouton-secondaire" disabled={enCours}>{enCours ? '…' : 'Envoyer'}</button>
      </div>
      {etat.erreur && <p role="alert" className="erreur">{etat.erreur}</p>}
    </form>
  );
}
