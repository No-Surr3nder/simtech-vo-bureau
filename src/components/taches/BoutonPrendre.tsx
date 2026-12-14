'use client';

import { useTransition } from 'react';
import { useAnnonce } from '@/components/Annonces';
import { prendreTacheAction } from '@/lib/taches/actions';

/** « Je prends » : la tâche passe chez toi ; si quelqu'un a été plus rapide, on le dit. */
export function BoutonPrendre({ id, principal = false }: { id: string; principal?: boolean }) {
  const annoncer = useAnnonce();
  const [enCours, demarrer] = useTransition();
  return (
    <button type="button" disabled={enCours}
      className={`bouton ${principal ? 'bouton-principal' : 'bouton-principal bouton-petit'}`}
      onClick={() => demarrer(async () => {
        const { erreur } = await prendreTacheAction(id);
        annoncer(erreur ? { texte: erreur, erreur: true } : { texte: 'C’est pour toi.' });
      })}>
      {enCours ? 'Un instant…' : 'Je prends'}
    </button>
  );
}
