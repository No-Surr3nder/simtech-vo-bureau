'use client';

import { useFormulaire } from '@/components/useFormulaire';
import { ajouterALEquipeAction, type EtatFormulaire } from '@/lib/sessions/actions';
import type { MembreChoix } from '@/lib/taches/lecture';

/** Ajouter quelqu'un à l'équipe : un membre du bureau ou un formateur. */
export function AjouterALEquipe({ evenement, membres, proposerResponsable }: { evenement: string; membres: MembreChoix[]; proposerResponsable: boolean }) {
  const [etat, envoyer, enCours] = useFormulaire<EtatFormulaire>(ajouterALEquipeAction.bind(null, evenement), {}, { vider: true });
  const formateurs = membres.filter((m) => m.formateur);
  const bureau = membres.filter((m) => !m.formateur);
  return (
    <form onSubmit={envoyer} className="ajout-equipe">
      <label className="sr-only" htmlFor="membre-equipe">Qui ajouter</label>
      <select id="membre-equipe" name="membre" className="champ champ-compact" defaultValue="" required>
        <option value="" disabled>Ajouter quelqu’un…</option>
        {formateurs.length > 0 && <optgroup label="Formateurs">{formateurs.map((m) => <option key={m.id} value={m.id}>{m.prenom} {m.nom}</option>)}</optgroup>}
        {bureau.length > 0 && <optgroup label="Bureau">{bureau.map((m) => <option key={m.id} value={m.id}>{m.prenom} {m.nom}</option>)}</optgroup>}
      </select>
      {proposerResponsable && <label className="choix-case"><input type="checkbox" name="responsable" /> Responsable sur place</label>}
      <button type="submit" className="bouton bouton-secondaire" disabled={enCours}>{enCours ? '…' : 'Ajouter'}</button>
      {etat.erreur && <p role="alert" className="erreur w-full">{etat.erreur}</p>}
    </form>
  );
}
