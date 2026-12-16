'use client';

import { useOptimistic, useTransition } from 'react';
import { useAnnonce } from '@/components/Annonces';
import { prendreTacheAction } from '@/lib/taches/actions';

/**
 * « Je prends » : la tâche passe chez toi tout de suite à l'écran ; si quelqu'un a été plus rapide,
 * le bouton revient et on le dit.
 */
export function BoutonPrendre({ id, principal = false }: { id: string; principal?: boolean }) {
  const annoncer = useAnnonce();
  const [prise, prendre] = useOptimistic(false, () => true);
  const [, demarrer] = useTransition();
  return (
    <button type="button" disabled={prise} aria-live="polite"
      className={`bouton ${principal ? 'bouton-principal' : 'bouton-secondaire bouton-petit'}`}
      onClick={() => demarrer(async () => {
        prendre(null);
        const { erreur } = await prendreTacheAction(id);
        annoncer(erreur ? { texte: erreur, erreur: true } : { texte: 'C’est pour toi.' });
      })}>
      {prise ? '✓ Pour toi' : 'Je prends'}
    </button>
  );
}
