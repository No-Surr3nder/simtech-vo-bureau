'use client';

import { useActionState, useRef } from 'react';
import { ajouterNoteDossierAction, type EtatFormulaire } from '@/lib/dossiers/actions';

/** Une note pour le bureau sous le fil du dossier. Le client ne la voit jamais. */
export function FormulaireNoteDossier({ id }: { id: string }) {
  const formulaire = useRef<HTMLFormElement>(null);
  const [etat, envoyer, enCours] = useActionState<EtatFormulaire, FormData>(async (avant, form) => {
    const resultat = await ajouterNoteDossierAction(avant, form);
    if (!resultat.erreur) formulaire.current?.reset();
    return resultat;
  }, {});
  return (
    <form ref={formulaire} action={envoyer} className="mt-3 grid gap-2">
      <input type="hidden" name="id" value={id} />
      <div className="flex gap-2">
        <input name="texte" required maxLength={2000} placeholder="Une note pour le bureau…" aria-label="Ta note" className="champ" autoComplete="off" />
        <button type="submit" className="bouton bouton-secondaire" disabled={enCours}>{enCours ? '…' : 'Ajouter'}</button>
      </div>
      <p className="aide mt-0">Le client ne voit jamais les notes.</p>
      {etat.erreur && <p role="alert" className="erreur">{etat.erreur}</p>}
    </form>
  );
}
