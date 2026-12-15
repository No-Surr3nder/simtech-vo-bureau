'use client';

import { useState, useTransition } from 'react';
import { remplacerFichierAction } from '@/lib/supports/actions';
import { deposerFichier } from '@/lib/supports/depot';

/** Une nouvelle version du fichier : les formations qui l'ont choisi ont tout de suite la bonne. */
export function RemplacerFichier({ support }: { support: string }) {
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const remplacer = (f: File | undefined) => f && demarrer(async () => {
    setErreur(null);
    const depot = await deposerFichier(f);
    if ('erreur' in depot) return setErreur(depot.erreur);
    const r = await remplacerFichierAction(support, depot.chemin);
    if (r.erreur) setErreur(r.erreur);
  });
  return (
    <>
      <label className="lien-discret" aria-disabled={enCours}>
        {enCours ? 'Envoi…' : 'Nouvelle version'}
        <input type="file" className="sr-only" disabled={enCours} onChange={(e) => remplacer(e.target.files?.[0])} />
      </label>
      {erreur && <p role="alert" className="erreur w-full">{erreur}</p>}
    </>
  );
}
