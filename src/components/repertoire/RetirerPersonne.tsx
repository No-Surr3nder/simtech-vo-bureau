'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { useAnnonce } from '@/components/Annonces';
import { restaurerFicheAction, retirerPersonneAction } from '@/lib/repertoire/actions';

/** Retirer quelqu'un du répertoire : « Annuler » le remet tel quel. Le journal du bureau en garde la trace. */
export function RetirerPersonne({ id, nom }: { id: string; nom: string }) {
  const [enCours, lancer] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const annoncer = useAnnonce();
  const router = useRouter();
  const retirer = () => lancer(async () => {
    const r = await retirerPersonneAction(id);
    if (r.erreur || !r.fiche) {
      setErreur(r.erreur ?? 'Ça n’a pas marché. Réessaie dans un instant.');
      return;
    }
    const fiche = r.fiche;
    annoncer({
      texte: `Fiche de ${nom} retirée du répertoire.`,
      annuler: async () => {
        const remise = await restaurerFicheAction(fiche);
        if (remise.erreur) annoncer({ texte: remise.erreur, erreur: true });
        else router.push(`/repertoire/${id}`);
      },
    });
    router.push('/repertoire');
  });
  return (
    <div className="mt-8 border-t border-[var(--trait)] pt-5">
      <button type="button" className="lien-discret text-[var(--rouge)]" disabled={enCours}
              onClick={retirer}>
        {enCours ? 'Retrait…' : `Retirer ${nom} du répertoire`}
      </button>
      {erreur && <p role="alert" className="erreur mt-2">{erreur}</p>}
    </div>
  );
}
