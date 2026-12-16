'use client';

import { useOptimistic, useState, useTransition } from 'react';
import { Icone } from '@/components/Icone';
import { retirerFichierAction } from '@/lib/dossiers/fichiers-actions';
import type { FichierDossier } from '@/lib/dossiers/fichiers';
import { sorteFichier, tailleLisible } from '@/lib/supports/format';
import { jourEtMois } from '@/lib/taches/dates';

interface Props { dossier: string; fichiers: FichierDossier[]; moi: { id: string; admin: boolean }; aujourdhui: string }

const COURT: Record<string, string> = { PDF: 'PDF', Image: 'IMG', Document: 'DOC', Tableur: 'XLS', Diaporama: 'PPT', Vidéo: 'VID', Audio: 'SON' };

/**
 * Les fichiers d'un dossier : un toucher l'ouvre, la flèche le télécharge. Le retirer ne touche pas au
 * mail d'où il vient : la pièce jointe y reste, prête à être rangée de nouveau.
 */
export function FichiersDossier({ dossier, fichiers, moi, aujourdhui }: Props) {
  const [visibles, retirerDeSuite] = useOptimistic(fichiers, (liste: FichierDossier[], id: string) => liste.filter((f) => f.id !== id));
  const [, demarrer] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);

  if (visibles.length === 0) {
    return <p className="carte p-4 text-doux">Pas encore de fichier. Dans un mail du dossier, « Ranger » garde ici une pièce jointe.</p>;
  }

  const retirer = (f: FichierDossier) => {
    setErreur(null);
    demarrer(async () => {
      retirerDeSuite(f.id);
      const r = await retirerFichierAction(f.id);
      if (r.erreur) setErreur(r.erreur);
    });
  };

  return (
    <>
      {erreur && <p className="erreur mb-2" role="alert">{erreur}</p>}
      <ul className="fichiers-dossier">
        {visibles.map((f) => {
          const lien = `/dossiers/${dossier}/fichiers/${f.id}`;
          const sorte = sorteFichier(f.nom, f.type);
          return (
            <li key={f.id} className="piece-mail">
              <a href={lien} target="_blank" rel="noopener" className="piece-ouvrir" title={`Ouvrir ${f.nom}`}>
                <span className={`piece-pastille ${sorte === 'PDF' ? 'pdf' : sorte === 'Image' ? 'image' : ''}`} aria-hidden>{COURT[sorte] ?? sorte.slice(0, 3)}</span>
                <span className="min-w-0 flex-1">
                  <span className="piece-nom">{f.nom}</span>
                  <span className="piece-meta">
                    {tailleLisible(f.taille)} · {jourEtMois(f.ajouteLe.slice(0, 10), aujourdhui)}{f.ajoutePar ? `, ${f.ajoutePar.id === moi.id ? 'toi' : f.ajoutePar.prenom}` : ''}
                  </span>
                </span>
              </a>
              <span className="piece-actions">
                <a href={`${lien}?telecharger`} className="piece-action" aria-label={`Télécharger ${f.nom}`} title="Télécharger">
                  <Icone nom="telecharger" className="size-[18px]" />
                </a>
                {(f.ajoutePar?.id === moi.id || moi.admin) && (
                  <button type="button" className="piece-action" onClick={() => retirer(f)} aria-label={`Retirer ${f.nom} du dossier`}
                    title={f.mail ? 'Retirer du dossier (la pièce reste dans le mail)' : 'Retirer du dossier'}>
                    <Icone nom="croix" className="size-4" />
                  </button>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
}
