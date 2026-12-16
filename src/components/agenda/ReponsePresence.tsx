'use client';

import { useOptimistic, useTransition } from 'react';
import { useAnnonce } from '@/components/Annonces';
import { repondrePresenceAction } from '@/lib/agenda/actions';

type Allure = 'entete' | 'ligne';

/**
 * « Je viens » / « Je ne peux pas » : la réponse s'affiche tout de suite, le serveur suit. S'il
 * refuse, la réponse d'avant revient et on le dit.
 */
export function ReponsePresence({ evenement, vient, allure }: { evenement: string; vient: boolean | null; allure: Allure }) {
  const annoncer = useAnnonce();
  const [affiche, choisir] = useOptimistic(vient, (_: boolean | null, v: boolean) => v);
  const [, demarrer] = useTransition();
  const repondre = (v: boolean) => demarrer(async () => {
    choisir(v);
    const { erreur } = await repondrePresenceAction(evenement, v);
    if (erreur) annoncer({ texte: erreur, erreur: true });
  });

  // Sur l'accueil : une fois répondu, la ligne dit simplement la réponse (elle disparaîtra au prochain passage).
  if (allure === 'ligne') {
    if (affiche !== null) return <span className="shrink-0 text-sm font-semibold text-doux" role="status">{affiche ? '✓ Tu viens' : 'Tu ne viens pas'}</span>;
    return (
      <span className="flex shrink-0 gap-1.5">
        <button type="button" className="bouton bouton-principal bouton-petit" onClick={() => repondre(true)}>Oui</button>
        <button type="button" className="bouton bouton-secondaire bouton-petit" onClick={() => repondre(false)}>Non</button>
      </span>
    );
  }
  if (allure === 'entete' && affiche === null) {
    return (
      <div className="flex gap-2" role="group" aria-label="Tu viens ?">
        <button type="button" className="bouton bouton-principal" onClick={() => repondre(true)}>Je viens</button>
        <button type="button" className="bouton bouton-secondaire" onClick={() => repondre(false)}>Je ne peux pas</button>
      </div>
    );
  }
  return (
    <div className="segment" role="group" aria-label="Ta réponse, que tu peux changer">
      <button type="button" aria-pressed={affiche === true} onClick={() => repondre(true)}>{affiche === true ? '✓ Je viens' : 'Je viens'}</button>
      <button type="button" aria-pressed={affiche === false} onClick={() => repondre(false)}>Je ne peux pas</button>
    </div>
  );
}
