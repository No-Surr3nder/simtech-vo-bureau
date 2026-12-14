'use client';

import { useTransition } from 'react';
import { useAnnonce } from '@/components/Annonces';
import { lacherMailAction, prendreMailAction, reglerMailAction, rouvrirMailAction } from '@/lib/courrier/actions';
import type { BoutonMail as Bouton } from '@/lib/courrier/format';

/** Le seul bouton noir d'un mail, avec « Annuler » juste après. */
export function BoutonMail({ id, bouton }: { id: string; bouton: Bouton }) {
  const annoncer = useAnnonce();
  const [enCours, demarrer] = useTransition();
  const agir = () => demarrer(async () => {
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
    <button type="button" onClick={agir} disabled={enCours} className={`bouton ${bouton.sorte === 'rouvrir' ? 'bouton-secondaire' : 'bouton-principal'}`}>
      {enCours ? 'Un instant…' : bouton.libelle}
    </button>
  );
}
