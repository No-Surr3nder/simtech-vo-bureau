'use client';

import { useEffect, useRef, useTransition } from 'react';
import Link from 'next/link';
import { useAnnonce } from '@/components/Annonces';
import { ignorerMailAction, lacherMailAction, mailEnTacheAction, rouvrirMailAction } from '@/lib/courrier/actions';
import type { Conversation } from '@/lib/courrier/types';

interface Props { id: string; conversation: Pick<Conversation, 'etat' | 'prisPar' | 'dossier' | 'client'>; moi: string; admin: boolean; tache: string | null }

/** « ⋯ » : tout ce qui n'est pas la prochaine chose à faire. */
export function MenuMail({ id, conversation: c, moi, admin, tache }: Props) {
  const menu = useRef<HTMLDetailsElement>(null);
  const annoncer = useAnnonce();
  const [, demarrer] = useTransition();
  useEffect(() => {
    const fermer = (e: MouseEvent | KeyboardEvent) => {
      if (!menu.current?.open) return;
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !menu.current.contains(e.target as Node)) menu.current.open = false;
    };
    document.addEventListener('click', fermer);
    document.addEventListener('keydown', fermer);
    return () => {
      document.removeEventListener('click', fermer);
      document.removeEventListener('keydown', fermer);
    };
  }, []);
  const ouvert = c.etat === 'a_traiter' || c.etat === 'en_cours';
  const geste = (action: () => Promise<{ erreur?: string }>, texte: string, annuler?: () => Promise<unknown>) => () => demarrer(async () => {
    if (menu.current) menu.current.open = false;
    const { erreur } = await action();
    annoncer(erreur ? { texte: erreur, erreur: true } : { texte, annuler: annuler ? async () => { await annuler(); } : undefined });
  });

  return (
    <details ref={menu} className="menu-plus">
      <summary className="bouton bouton-secondaire" aria-label="Plus d’actions sur le mail">⋯</summary>
      <div className="menu-plus-contenu" role="menu">
        {tache
          ? <Link role="menuitem" href={`/taches/${tache}`}>Voir la tâche</Link>
          : ouvert && <button role="menuitem" type="button" onClick={geste(() => mailEnTacheAction(id), 'Tâche créée.')}>En faire une tâche pour moi</button>}
        {c.dossier && <Link role="menuitem" href={`/dossiers/${c.dossier.id}`}>Voir le dossier</Link>}
        {c.client && <Link role="menuitem" href={`/clients/${c.client.id}`}>Voir le client</Link>}
        {!c.dossier && <Link role="menuitem" href="/dossiers/nouveau">Ouvrir un dossier</Link>}
        {c.etat === 'en_cours' && (c.prisPar?.id === moi || admin) && (
          <button role="menuitem" type="button" onClick={geste(() => lacherMailAction(id), 'Le mail est de nouveau à prendre.')}>
            {c.prisPar?.id === moi ? 'Je ne m’en occupe plus' : `Libérer (${c.prisPar?.prenom} s’en occupe)`}
          </button>
        )}
        {ouvert && <button role="menuitem" type="button" onClick={geste(() => ignorerMailAction(id), 'Mail écarté.', () => rouvrirMailAction(id))}>Rien à faire (l’écarter)</button>}
      </div>
    </details>
  );
}
