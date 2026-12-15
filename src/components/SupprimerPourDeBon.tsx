'use client';

import { useState, useTransition } from 'react';

/**
 * Supprimer pour de bon (les essais, les erreurs de saisie). La seule action de l'appli qui ne
 * s'annule pas : on dit ce qui part, puis on confirme. Réservé aux administrateurs.
 */
export function SupprimerPourDeBon({ quoi, explication, supprimer, discret = false }: {
  quoi: string;
  explication: string;
  supprimer: () => Promise<{ erreur?: string } | void>;
  /** Dans une liste : le lien reste gris, le rouge n'arrive qu'à la confirmation. */
  discret?: boolean;
}) {
  const [ouvert, setOuvert] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  if (!ouvert) return <button type="button" className={`lien-discret ${discret ? '' : 'lien-danger'}`} onClick={() => setOuvert(true)}>{discret ? 'Supprimer' : `Supprimer ${quoi}`}</button>;
  const confirmer = () => demarrer(async () => {
    const r = await supprimer();
    if (r?.erreur) setErreur(r.erreur);
  });
  return (
    <div className="carte grid gap-3 p-4" role="group" aria-label={`Supprimer ${quoi}`}>
      <span>
        <b className="block font-semibold">Supprimer {quoi} pour de bon ?</b>
        <span className="block text-sm text-doux">{explication} Ça ne s’annule pas ; le journal en garde la trace.</span>
      </span>
      {erreur && <p role="alert" className="erreur">{erreur}</p>}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <button type="button" className="bouton bouton-danger" onClick={confirmer} disabled={enCours}>{enCours ? 'Suppression…' : 'Supprimer pour de bon'}</button>
        <button type="button" className="lien-discret" onClick={() => { setOuvert(false); setErreur(null); }}>Garder</button>
      </div>
    </div>
  );
}
