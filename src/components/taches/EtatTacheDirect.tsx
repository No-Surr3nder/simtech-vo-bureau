'use client';

import { useOptimistic, useTransition } from 'react';
import { useAnnonce } from '@/components/Annonces';
import { Avatar } from '@/components/Elements';
import { changerEtatEtRafraichirAction } from '@/lib/taches/actions';
import { ETATS_TACHE, LIBELLES_ETAT, type EtatTache, type Personne } from '@/lib/taches/types';

interface Props { id: string; etat: EtatTache; responsable: Personne | null; moi: string; partie: 'principal' | 'segment' }

/**
 * L'état d'une tâche, sur sa page : « C'est fait », « Rouvrir » et le choix À faire · En cours ·
 * Fini changent tout de suite à l'écran ; le serveur suit, puis la page se met à jour. S'il refuse,
 * l'état d'avant revient et on le dit.
 */
export function EtatTacheDirect({ id, etat, responsable, moi, partie }: Props) {
  const annoncer = useAnnonce();
  const [affiche, changer] = useOptimistic(etat, (_: EtatTache, e: EtatTache) => e);
  const [, demarrer] = useTransition();
  const aller = (cible: EtatTache) => demarrer(async () => {
    if (cible === affiche) return;
    changer(cible);
    const r = await changerEtatEtRafraichirAction(id, cible);
    if (r.erreur) {
      annoncer({ texte: r.erreur, erreur: true });
      return;
    }
    if (cible === 'fini') annoncer({ texte: 'Tâche finie.', annuler: async () => { await changerEtatEtRafraichirAction(id, r.avant ?? etat); } });
  });

  if (partie === 'principal') {
    return affiche !== 'fini'
      ? <button type="button" className="bouton bouton-principal" onClick={() => aller('fini')}>C’est fait</button>
      : <button type="button" className="bouton bouton-secondaire" onClick={() => aller('a_faire')}>Rouvrir</button>;
  }
  return (
    <div className="segment mt-4" role="group" aria-label="État de la tâche">
      {ETATS_TACHE.map((e) => (
        <button key={e} type="button" aria-pressed={affiche === e} onClick={() => aller(e)}>
          {e === 'en_cours' && affiche === e && responsable && <Avatar prenom={responsable.prenom} taille="size-[18px]" />}
          {LIBELLES_ETAT[e]}{e === 'en_cours' && affiche === e && responsable ? ` · ${responsable.id === moi ? 'toi' : responsable.prenom}` : ''}
        </button>
      ))}
    </div>
  );
}
