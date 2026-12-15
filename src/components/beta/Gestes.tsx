'use client';

import { useState, useTransition } from 'react';
import { changerBetaAction, supprimerInvitationAction } from '@/lib/beta/actions';
import { PROLONGATION_JOURS } from '@/lib/beta/types';

/** Prolonger ou arrêter la bêta d'un testeur. Le compte reste dans les deux cas. */
export function GestesTesteur({ testeur, actif }: { testeur: string; actif: boolean }) {
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const faire = (geste: 'prolonger' | 'arreter') => demarrer(async () => setErreur((await changerBetaAction(testeur, geste)).erreur ?? null));
  return (
    <span className="actions-support">
      <button type="button" className="lien-discret" disabled={enCours} onClick={() => faire('prolonger')}>{actif ? `+ ${PROLONGATION_JOURS} jours` : `Rouvrir ${PROLONGATION_JOURS} jours`}</button>
      {actif && <button type="button" className="lien-discret" disabled={enCours} onClick={() => faire('arreter')}>Arrêter</button>}
      {erreur && <span role="alert" className="erreur w-full">{erreur}</span>}
    </span>
  );
}

/** Supprimer une invitation pas encore utilisée : le lien ne marche plus. */
export function SupprimerInvitation({ invitation }: { invitation: string }) {
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  return (
    <span className="actions-support">
      <button type="button" className="lien-discret" disabled={enCours} onClick={() => demarrer(async () => setErreur((await supprimerInvitationAction(invitation)).erreur ?? null))}>Retirer le lien</button>
      {erreur && <span role="alert" className="erreur w-full">{erreur}</span>}
    </span>
  );
}
