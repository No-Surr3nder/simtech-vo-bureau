'use client';

import { useTransition } from 'react';
import { useAnnonce } from '@/components/Annonces';
import { validerDechargeAction } from '@/lib/asso/actions';

/** Valider le texte de la décharge (après relecture par l'assureur), ou le repasser en projet. */
export function BoutonDecharge({ valide }: { valide: boolean }) {
  const annoncer = useAnnonce();
  const [enCours, demarrer] = useTransition();
  const basculer = () => demarrer(async () => {
    const { erreur } = await validerDechargeAction(!valide);
    if (erreur) annoncer({ texte: erreur, erreur: true });
    else annoncer({ texte: valide ? 'Décharge repassée en projet.' : 'Décharge validée.', annuler: async () => { await validerDechargeAction(valide); } });
  });
  return (
    <button type="button" className="bouton bouton-secondaire" onClick={basculer} disabled={enCours}>
      {enCours ? 'Un instant…' : valide ? 'Repasser en projet' : 'Marquer le texte comme validé'}
    </button>
  );
}
