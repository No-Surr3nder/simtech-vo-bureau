'use client';

import { useState, useTransition } from 'react';
import { retirerPersonneAction } from '@/lib/repertoire/actions';

/** Retirer quelqu'un du répertoire. Le journal du bureau en garde la trace. */
export function RetirerPersonne({ id, nom }: { id: string; nom: string }) {
  const [enCours, lancer] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  return (
    <div className="mt-8 border-t border-[var(--trait)] pt-5">
      <button type="button" className="lien-discret text-[var(--rouge)]" disabled={enCours}
              onClick={() => lancer(async () => { const r = await retirerPersonneAction(id); if (r?.erreur) setErreur(r.erreur); })}>
        {enCours ? 'Retrait…' : `Retirer ${nom} du répertoire`}
      </button>
      {erreur && <p role="alert" className="erreur mt-2">{erreur}</p>}
    </div>
  );
}
