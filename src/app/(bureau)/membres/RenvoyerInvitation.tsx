'use client';

import { useTransition } from 'react';
import { useAnnonce } from '@/components/Annonces';
import { renvoyerInvitationAction } from '@/lib/membres/actions';

/** Pour un membre invité qui ne s'est jamais connecté : renvoyer le mail de bienvenue. */
export function RenvoyerInvitation({ id }: { id: string }) {
  const [enCours, demarrer] = useTransition();
  const annoncer = useAnnonce();
  return (
    <button type="button" className="lien-discret" disabled={enCours}
            onClick={() => demarrer(async () => {
              const r = await renvoyerInvitationAction(id);
              annoncer(r.erreur ? { texte: r.erreur, erreur: true } : { texte: r.ok ?? 'Invitation renvoyée.' });
            })}>
      {enCours ? 'Envoi…' : 'Renvoyer l’invitation'}
    </button>
  );
}
