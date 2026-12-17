'use client';

import { useActionState, useState, useTransition } from 'react';
import { refuserFraisAction, rembourserFraisAction, type Resultat } from '@/lib/frais/actions';

/** Pour qui rembourse (trésorier ou administrateur) : un geste principal (« Remboursé »), et « Ne pas rembourser » avec le motif. */
export function TraiterFrais({ frais, prenom }: { frais: string; prenom: string }) {
  const [refus, setRefus] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const [etat, refuser, refusEnCours] = useActionState<Resultat, FormData>(refuserFraisAction.bind(null, frais), {});
  const rembourser = () => demarrer(async () => {
    const r = await rembourserFraisAction(frais);
    setErreur(r.erreur ?? null);
  });
  if (refus) {
    return (
      <form action={refuser} className="carte grid gap-3 p-4">
        <label className="etiquette" htmlFor="motif">Pourquoi ? {prenom} le lira.</label>
        <input id="motif" name="motif" maxLength={300} className="champ -mt-2" placeholder="Ticket illisible, frais déjà payé par le SDIS…" autoFocus />
        {etat.erreur && <p role="alert" className="erreur">{etat.erreur}</p>}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <button type="submit" className="bouton bouton-secondaire" disabled={refusEnCours}>{refusEnCours ? '…' : 'Ne pas rembourser'}</button>
          <button type="button" className="lien-discret" onClick={() => setRefus(false)}>Garder en attente</button>
        </div>
      </form>
    );
  }
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <button type="button" className="bouton bouton-principal" onClick={rembourser} disabled={enCours}>{enCours ? '…' : `C’est remboursé à ${prenom}`}</button>
        <button type="button" className="lien-discret" onClick={() => setRefus(true)}>Ne pas rembourser…</button>
      </div>
      {erreur && <p role="alert" className="erreur">{erreur}</p>}
    </div>
  );
}
