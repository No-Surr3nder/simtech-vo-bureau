'use client';

import { saisirSoldeDepartAction, type EtatSolde } from '@/lib/compta/actions';
import { useFormulaire } from '@/components/useFormulaire';

/** Le solde de la banque au départ de la compta : la seule chose à saisir à la main pour démarrer. */
export function SoldeDepart({ debut, actuel }: { debut: string; actuel: number | null }) {
  const [etat, envoyer, enCours] = useFormulaire<EtatSolde>(saisirSoldeDepartAction, {});
  const jour = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(`${debut}T12:00:00Z`)).replace(/^1 /, '1er ');
  return (
    <form onSubmit={envoyer} className="carte grid gap-2 p-4">
      <label htmlFor="solde-depart" className="font-semibold">Solde de la banque au {jour}</label>
      <p className="text-sm text-doux">
        {actuel === null
          ? 'Le montant du relevé à cette date : la compta part de là, pour que la banque de l’appli tombe juste.'
          : 'Déjà saisi. Le changer remplace l’ancien (il reste tracé dans le journal).'}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <div className="champ-euros max-w-48">
          <input id="solde-depart" name="montant" inputMode="decimal" autoComplete="off" required className="champ"
                 placeholder="0,00" defaultValue={actuel === null ? '' : String(actuel).replace('.', ',')} />
          <span aria-hidden="true">€</span>
        </div>
        <button type="submit" className={`bouton ${actuel === null ? 'bouton-principal' : 'bouton-secondaire'}`} disabled={enCours}>
          {enCours ? 'Enregistrement…' : 'Enregistrer'}
        </button>
      </div>
      {etat.erreur && <p role="alert" className="erreur">{etat.erreur}</p>}
      {etat.ok && <p role="status" className="succes">{etat.ok}</p>}
    </form>
  );
}
