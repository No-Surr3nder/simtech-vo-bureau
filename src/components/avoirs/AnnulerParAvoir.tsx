'use client';

import { useState, useTransition } from 'react';
import { creerAvoirAction } from '@/lib/avoirs/actions';

/**
 * Une erreur sur une facture validée ? Elle ne se modifie plus : on l'annule en entier par un avoir,
 * puis on refait la facture depuis le devis. Préparer l'avoir, c'est donner son premier avis.
 */
export function AnnulerParAvoir({ facture, numero }: { facture: string; numero: string }) {
  const [ouvert, setOuvert] = useState(false);
  const [motif, setMotif] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();

  if (!ouvert) {
    return <div className="mt-4"><button type="button" className="ls-lien" onClick={() => setOuvert(true)}>Une erreur ? Annuler par un avoir</button></div>;
  }
  const preparer = (e: React.FormEvent) => {
    e.preventDefault();
    demarrer(async () => {
      const r = await creerAvoirAction(facture, motif);
      if (r?.erreur) setErreur(r.erreur);
    });
  };
  return (
    <form onSubmit={preparer} className="carte mt-4 grid gap-3 p-4">
      <span>
        <b className="block font-semibold">Annuler la facture {numero} par un avoir</b>
        <span className="block text-sm text-doux">
          Une facture validée ne se modifie plus. L’avoir l’annule en entier, elle garde son numéro ; tu pourras ensuite refaire la facture depuis le devis.
          Un autre membre du bureau donne le second avis.
        </span>
      </span>
      <label className="grid gap-1.5 text-sm font-medium">Pourquoi ?
        <textarea className="champ min-h-20" value={motif} onChange={(e) => setMotif(e.target.value)} maxLength={500} required minLength={3}
          placeholder="Erreur sur le nombre de stagiaires, mauvaise adresse de facturation…" />
      </label>
      {erreur && <p role="alert" className="erreur">{erreur}</p>}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <button type="submit" className="bouton bouton-secondaire" disabled={enCours}>{enCours ? 'Un instant…' : 'Préparer l’avoir'}</button>
        <button type="button" className="ls-lien" onClick={() => { setOuvert(false); setErreur(null); }}>Annuler</button>
      </div>
    </form>
  );
}
