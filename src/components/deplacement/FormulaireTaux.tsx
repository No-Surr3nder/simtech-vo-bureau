'use client';

import { useFormulaire } from '@/components/useFormulaire';
import { reglerTauxKmAction, type EtatFormulaire } from '@/lib/agenda/actions';

export function FormulaireTaux({ taux }: { taux: number | null }) {
  const [etat, envoyer, enCours] = useFormulaire<EtatFormulaire>(reglerTauxKmAction, {});
  return (
    <form onSubmit={envoyer} className="mt-3 grid gap-2">
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-sm font-medium">Taux au km voté (€)
          <input name="taux_km" inputMode="decimal" defaultValue={taux === null ? '' : String(taux).replace('.', ',')} placeholder="Pas encore voté" className="champ max-w-48" />
        </label>
        <button type="submit" className="bouton bouton-secondaire" disabled={enCours}>{enCours ? '…' : 'Enregistrer'}</button>
      </div>
      <p className="aide">À régler seulement après le vote du bureau. Laisse vide tant qu’il n’est pas voté : l’appli affiche « [à compléter] ».</p>
      {etat.erreur && <p role="alert" className="erreur">{etat.erreur}</p>}
    </form>
  );
}
