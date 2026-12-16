'use client';

import { useFormulaire } from '@/components/useFormulaire';
import { reglerAssistantAction, type EtatReglage } from '@/lib/assistant/actions';

/** Pour un administrateur : l'assistant en marche ou arrêté, son plafond du mois, et la lecture de la banque. */
export function ReglageAssistant({ actif, plafond, banque, qontoBranche }: { actif: boolean; plafond: number; banque: boolean; qontoBranche: boolean }) {
  const [etat, envoyer, enCours] = useFormulaire<EtatReglage>(reglerAssistantAction, {});
  return (
    <form onSubmit={envoyer} className="carte grid gap-4 p-4">
      <label className="flex items-center justify-between gap-4">
        <span><b className="block font-semibold">En marche</b><span className="text-sm text-doux">Arrêté, la barre ne fait plus que chercher.</span></span>
        <input type="checkbox" name="actif" defaultChecked={actif} className="size-5" />
      </label>
      <label className="flex items-center justify-between gap-4">
        <span>
          <b className="block font-semibold">Banque</b>
          <span className="text-sm text-doux">
            Solde et mouvements des 90 derniers jours, sans l’IBAN. Les libellés passent chez Anthropic pour la réponse.
            {!qontoBranche && ' Qonto n’est pas encore branché : il manque sa clé dans Vercel.'}
          </span>
        </span>
        <input type="checkbox" name="banque" defaultChecked={banque} className="size-5" />
      </label>
      <label className="grid gap-1.5">
        <span className="etiquette">Plafond du mois, en dollars</span>
        <input name="plafond" inputMode="decimal" defaultValue={String(plafond).replace('.', ',')} className="champ max-w-40" />
        <span className="aide">Atteint, l’assistant s’arrête jusqu’au mois suivant. Les crédits de l’abonnement restent la vraie limite.</span>
      </label>
      {etat.erreur && <p role="alert" className="erreur">{etat.erreur}</p>}
      {etat.ok && <p role="status" className="text-sm text-[var(--vert)]">Enregistré.</p>}
      <div><button type="submit" className="bouton bouton-secondaire bouton-petit" disabled={enCours}>{enCours ? '…' : 'Enregistrer'}</button></div>
    </form>
  );
}
