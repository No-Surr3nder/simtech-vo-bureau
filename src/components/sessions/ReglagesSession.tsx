'use client';

import { useFormulaire } from '@/components/useFormulaire';
import { reglerSessionAction, type EtatFormulaire } from '@/lib/sessions/actions';

/** Ce que l'équipe lit sur sa fiche : le nombre de stagiaires et les consignes (accès, tenue, matériel). */
export function ReglagesSession({ evenement, stagiaires, consignes }: { evenement: string; stagiaires: number | null; consignes: string | null }) {
  const [etat, envoyer, enCours] = useFormulaire<EtatFormulaire>(reglerSessionAction.bind(null, evenement), {});
  return (
    <form onSubmit={envoyer} className="carte reglages-session">
      <label className="etiquette" htmlFor="stagiaires">Stagiaires</label>
      <input id="stagiaires" name="stagiaires" type="number" min={1} max={500} inputMode="numeric" defaultValue={stagiaires ?? ''} placeholder="12" className="champ champ-nombre" />
      <label className="etiquette mt-3" htmlFor="consignes">Consignes pour l’équipe</label>
      <textarea id="consignes" name="consignes" rows={3} maxLength={2000} defaultValue={consignes ?? ''} className="champ"
        placeholder="Accès, tenue, matériel à apporter… L’équipe le lit sur son téléphone." />
      <div className="mt-3 flex items-center gap-3">
        <button type="submit" className="bouton bouton-secondaire" disabled={enCours}>{enCours ? '…' : 'Enregistrer'}</button>
        {etat.ok && !enCours && <span className="text-sm text-doux" role="status">Enregistré.</span>}
        {etat.erreur && <p role="alert" className="erreur">{etat.erreur}</p>}
      </div>
    </form>
  );
}
