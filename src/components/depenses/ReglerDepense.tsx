'use client';

import { useState, useTransition } from 'react';
import { useAnnonce } from '@/components/Annonces';
import { reglerDepenseAction } from '@/lib/depenses/actions';
import { LIBELLES_MOYEN, MOYENS_PAIEMENT, type MoyenPaiement } from '@/lib/depenses/types';

/** Une dépense à payer : « Payée aujourd'hui », par le moyen choisi ; une payée : annuler le paiement. */
export function ReglerDepense({ depense, payee }: { depense: string; payee: boolean }) {
  const [moyen, setMoyen] = useState<MoyenPaiement>('virement');
  const [enCours, demarrer] = useTransition();
  const annoncer = useAnnonce();
  const agir = (choix: MoyenPaiement | null) => demarrer(async () => {
    const r = await reglerDepenseAction(depense, choix);
    if (r.erreur) annoncer({ texte: r.erreur, erreur: true });
    else annoncer({ texte: choix ? 'Dépense notée payée.' : 'Paiement annulé.', annuler: choix ? async () => { await reglerDepenseAction(depense, null); } : undefined });
  });
  if (payee) {
    return <button type="button" className="lien-discret" disabled={enCours} onClick={() => agir(null)}>Annuler le paiement</button>;
  }
  return (
    <div className="carte flex flex-wrap items-center gap-2 p-4">
      <span className="min-w-0 flex-1 font-semibold">Payée aujourd’hui, par</span>
      <select className="champ w-auto" value={moyen} onChange={(e) => setMoyen(e.target.value as MoyenPaiement)} aria-label="Moyen de paiement">
        {MOYENS_PAIEMENT.map((m) => <option key={m} value={m}>{LIBELLES_MOYEN[m]}</option>)}
      </select>
      <button type="button" className="bouton bouton-principal" disabled={enCours} onClick={() => agir(moyen)}>{enCours ? '…' : 'Noter payée'}</button>
    </div>
  );
}
