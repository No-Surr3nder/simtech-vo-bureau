'use client';

import { useOptimistic, useTransition } from 'react';
import { useAnnonce } from '@/components/Annonces';
import { lacherMailAction, prendreMailAction, reglerMailAction, rouvrirMailAction } from '@/lib/courrier/actions';
import { boutonSuivant, type BoutonMail as Bouton } from '@/lib/courrier/format';

/**
 * Le seul bouton noir d'un mail, avec « Annuler » juste après. Il passe tout de suite à l'étape
 * suivante, sans attendre le serveur ; si le serveur refuse, il revient et le dit.
 */
export function BoutonMail({ id, bouton }: { id: string; bouton: Bouton }) {
  const annoncer = useAnnonce();
  const [affiche, avancer] = useOptimistic(bouton, (b: Bouton) => boutonSuivant(b));
  const [, demarrer] = useTransition();
  const agir = () => demarrer(async () => {
    avancer(null);
    if (bouton.sorte === 'prendre') {
      const { erreur } = await prendreMailAction(id);
      annoncer(erreur ? { texte: erreur, erreur: true } : { texte: 'Le mail est pour toi.', annuler: async () => { await lacherMailAction(id); } });
    } else if (bouton.sorte === 'regler') {
      const { erreur } = await reglerMailAction(id);
      annoncer(erreur ? { texte: erreur, erreur: true } : { texte: 'Mail réglé.', annuler: async () => { await rouvrirMailAction(id); await prendreMailAction(id); } });
    } else {
      const { erreur } = await rouvrirMailAction(id);
      annoncer(erreur ? { texte: erreur, erreur: true } : { texte: 'Mail rouvert : il est à traiter.' });
    }
  });
  return (
    <button type="button" onClick={agir} className={`bouton ${affiche.sorte === 'rouvrir' ? 'bouton-secondaire' : 'bouton-principal'}`}>
      {affiche.libelle}
    </button>
  );
}
