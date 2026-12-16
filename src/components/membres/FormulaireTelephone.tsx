'use client';

import { useFormulaire } from '@/components/useFormulaire';
import { modifierTelephoneAction } from '@/lib/membres/actions';

/** Ton téléphone, facultatif : le bureau et ton équipe sur place peuvent t'appeler. */
export function FormulaireTelephone({ telephone }: { telephone: string | null }) {
  const [etat, envoyer, enCours] = useFormulaire<{ erreur?: string; ok?: boolean }>(modifierTelephoneAction, {});
  return (
    <form onSubmit={envoyer} className="carte grid gap-2 p-4">
      <label className="etiquette" htmlFor="telephone">Ton téléphone <span className="font-normal text-doux">(facultatif)</span></label>
      <div className="flex flex-wrap gap-2">
        <input id="telephone" name="telephone" type="tel" inputMode="tel" autoComplete="tel" defaultValue={telephone ?? ''} placeholder="06 12 34 56 78" className="champ max-w-[240px]" />
        <button type="submit" className="bouton bouton-secondaire" disabled={enCours}>{enCours ? '…' : 'Enregistrer'}</button>
      </div>
      <p className="text-sm text-doux">Visible du bureau, et de ton équipe pendant une session. Vide : personne ne le voit.</p>
      {etat.ok && !enCours && <p className="text-sm text-doux" role="status">Enregistré.</p>}
      {etat.erreur && <p role="alert" className="erreur">{etat.erreur}</p>}
    </form>
  );
}
