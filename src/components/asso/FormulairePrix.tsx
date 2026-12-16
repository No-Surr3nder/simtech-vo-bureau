'use client';

import { useFormulaire } from '@/components/useFormulaire';
import { reglerPrestationAction, type EtatFormulaire } from '@/lib/asso/actions';
import type { Prestation } from '@/lib/devis/types';

/** Le prix d'une prestation, après le vote du bureau. */
export function FormulairePrix({ prestation: p, aujourdhui }: { prestation: Prestation; aujourdhui: string }) {
  const [etat, envoyer, enCours] = useFormulaire<EtatFormulaire>(reglerPrestationAction, {});
  return (
    <form onSubmit={envoyer} className="grid gap-3 border-t border-[var(--trait)] px-4 py-4">
      <input type="hidden" name="code" value={p.code} />
      <div className="deux-champs">
        <label className="grid gap-1.5">
          <span className="etiquette">Prix voté (€)</span>
          <input name="prix" inputMode="decimal" defaultValue={p.prix === null ? '' : String(p.prix).replace('.', ',')} placeholder="Pas encore voté" className="champ" />
        </label>
        <label className="grid gap-1.5">
          <span className="etiquette">Voté le</span>
          <input name="vote_le" type="date" defaultValue={p.voteLe ?? aujourdhui} className="champ" />
        </label>
      </div>
      <label className="grid gap-1.5">
        <span className="etiquette">Conditions</span>
        <textarea name="conditions" rows={2} maxLength={600} defaultValue={p.conditions ?? ''} className="champ" />
      </label>
      <p className="aide">Seulement après un vote du bureau. Laisse le prix vide tant qu’il n’est pas voté : les devis affichent « À voter ».</p>
      {etat.erreur && <p role="alert" className="erreur">{etat.erreur}</p>}
      {etat.ok && <p role="status" className="succes">{etat.ok}</p>}
      <div><button type="submit" className="bouton bouton-secondaire" disabled={enCours}>{enCours ? '…' : 'Enregistrer le prix'}</button></div>
    </form>
  );
}
