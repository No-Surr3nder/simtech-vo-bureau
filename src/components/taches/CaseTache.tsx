'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useAnnonce } from '@/components/Annonces';
import { changerEtatTacheAction } from '@/lib/taches/actions';

/**
 * La case ronde d'une tâche. Cochée : « Tâche finie. Annuler » pendant 10 secondes ;
 * la ligne reste barrée à sa place, puis l'écran se met à jour.
 */
export function CaseTache({ id, titre, finie }: { id: string; titre: string; finie: boolean }) {
  const router = useRouter();
  const annoncer = useAnnonce();
  const [cochee, setCochee] = useState(finie);
  const [, demarrer] = useTransition();

  function basculer() {
    const cible = cochee ? 'a_faire' : 'fini';
    setCochee(!cochee);
    demarrer(async () => {
      const resultat = await changerEtatTacheAction(id, cible);
      if (resultat.erreur || !resultat.avant) {
        setCochee(cochee);
        annoncer({ texte: resultat.erreur ?? 'Ça n’a pas marché.', erreur: true });
        return;
      }
      const avant = resultat.avant;
      annoncer({
        texte: cible === 'fini' ? 'Tâche finie.' : 'Tâche rouverte.',
        annuler: async () => {
          setCochee(cochee);
          await changerEtatTacheAction(id, avant);
          router.refresh();
        },
        fin: () => router.refresh(),
      });
    });
  }

  return (
    <button type="button" role="checkbox" aria-checked={cochee} onClick={basculer}
      aria-label={cochee ? `Rouvrir « ${titre} »` : `Marquer « ${titre} » comme finie`} className="case">
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-3.5" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
    </button>
  );
}
