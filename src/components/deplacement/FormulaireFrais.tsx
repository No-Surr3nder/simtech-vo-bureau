'use client';

import { useFormulaire } from '@/components/useFormulaire';
import { enregistrerFraisReelsAction, type EtatFormulaire } from '@/lib/agenda/actions';

/** Péages, voitures, nuitées payées par l'asso : ce qu'on ne peut pas deviner. */
export function FormulaireFrais({ id, peages, voitures, nuitees }: { id: string; peages: number | null; voitures: number; nuitees: number }) {
  const [etat, envoyer, enCours] = useFormulaire<EtatFormulaire>(enregistrerFraisReelsAction, {});
  return (
    <form onSubmit={envoyer} className="frais-reels">
      <input type="hidden" name="id" value={id} />
      <label>Péages aller-retour (€)<input name="peages" inputMode="decimal" defaultValue={peages ?? ''} placeholder="0" className="champ" /></label>
      <label>Voitures<input name="voitures" type="number" min={1} max={10} defaultValue={voitures} className="champ" /></label>
      <label>Nuitées payées par l’asso<input name="nuitees" type="number" min={0} max={60} defaultValue={nuitees} className="champ" /></label>
      <button type="submit" className="bouton bouton-secondaire self-end" disabled={enCours}>{enCours ? '…' : 'Enregistrer'}</button>
      {etat.erreur && <p role="alert" className="erreur col-span-full">{etat.erreur}</p>}
    </form>
  );
}
