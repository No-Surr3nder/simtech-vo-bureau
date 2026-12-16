'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { useAnnonce } from '@/components/Annonces';
import { changerEtapeAction, cloreDossierAction, passerDossierAction, rouvrirDossierAction } from '@/lib/dossiers/actions';
import { etapeSuivante } from '@/lib/dossiers/format';
import { ETAPES, LIBELLES_ETAPE, type Dossier } from '@/lib/dossiers/types';
import type { MembreChoix } from '@/lib/taches/lecture';

interface Props {
  dossier: Dossier; peutAgir: boolean; membres: MembreChoix[]; moi: string;
  /** Le bouton noir n'avance pas l'étape (il ouvre le devis) : on la propose ici. */
  etapeDansMenu?: boolean;
}

/** « ⋯ » : tout ce qui n'est pas la prochaine chose à faire. */
export function MenuDossier({ dossier: d, peutAgir, membres, moi, etapeDansMenu = false }: Props) {
  const menu = useRef<HTMLDetailsElement>(null);
  const annoncer = useAnnonce();
  // Un geste du menu : le menu se ferme, et un refus de la base se dit (jamais un succès affiché à tort).
  const agir = async (geste: Promise<{ erreur?: string }>, reussite?: string) => {
    if (menu.current) menu.current.open = false;
    const { erreur } = await geste;
    if (erreur) annoncer({ texte: erreur, erreur: true });
    else if (reussite) annoncer({ texte: reussite, annuler: async () => { await rouvrirDossierAction(d.id); } });
  };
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
  const ouvert = !d.closLe;
  const precedente = d.etape ? ETAPES[ETAPES.indexOf(d.etape) - 1] : undefined;
  const suivante = d.etape ? etapeSuivante(d.etape) : null;
  const autres = membres.filter((m) => !m.formateur && m.id !== d.responsable?.id);

  return (
    <details ref={menu} className="menu-plus">
      <summary className="bouton bouton-secondaire" aria-label="Plus d’actions sur le dossier">⋯</summary>
      <div className="menu-plus-contenu" role="menu">
        <Link role="menuitem" href={`/dossiers/${d.id}/modifier`}>Modifier le dossier</Link>
        {ouvert && <Link role="menuitem" href={`/taches/nouvelle?dossier=${d.id}`}>Ajouter une tâche</Link>}
        {ouvert && d.sorte === 'affaire' && <Link role="menuitem" href={`/agenda/nouveau?sorte=formation&dossier=${d.id}`}>Ajouter une formation à l’agenda</Link>}
        {d.client && <Link role="menuitem" href={`/clients/${d.client.id}`}>Voir le client</Link>}
        {peutAgir && ouvert && (
          <form action={passerDossierAction.bind(null, d.id)} className="menu-plus-formulaire">
            <label className="etiquette" htmlFor={`passer-${d.id}`}>Passer le dossier</label>
            <div className="flex gap-2">
              <select id={`passer-${d.id}`} name="membre" className="champ" defaultValue="">
                <option value="" disabled>Choisis…</option>
                {autres.map((m) => <option key={m.id} value={m.id}>{m.id === moi ? 'Moi' : `${m.prenom} ${m.nom}`}</option>)}
                <option value="personne">Le remettre à prendre</option>
              </select>
              <button type="submit" className="bouton bouton-secondaire bouton-petit">Passer</button>
            </div>
          </form>
        )}
        {peutAgir && ouvert && etapeDansMenu && suivante && d.sorte === 'affaire' && (
          <button role="menuitem" type="button" onClick={() => agir(changerEtapeAction(d.id, suivante))}>Passer à l’étape {LIBELLES_ETAPE[suivante]}</button>
        )}
        {peutAgir && ouvert && precedente && d.sorte === 'affaire' && (
          <button role="menuitem" type="button" onClick={() => agir(changerEtapeAction(d.id, precedente))}>Revenir à l’étape {LIBELLES_ETAPE[precedente]}</button>
        )}
        {peutAgir && ouvert && (
          <>
            <button role="menuitem" type="button" onClick={() => agir(cloreDossierAction(d.id, 'termine'), 'Dossier clos.')}>Clore : affaire terminée</button>
            <button role="menuitem" type="button" onClick={() => agir(cloreDossierAction(d.id, 'sans_suite'), 'Dossier clos : sans suite.')}>Clore : sans suite</button>
          </>
        )}
      </div>
    </details>
  );
}
