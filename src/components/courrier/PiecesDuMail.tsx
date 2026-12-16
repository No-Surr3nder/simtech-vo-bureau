'use client';

import Link from 'next/link';
import { useOptimistic, useState, useTransition } from 'react';
import { Icone } from '@/components/Icone';
import type { EtatPiece } from '@/lib/courrier/piece-format';
import { rangerPieceAction } from '@/lib/dossiers/fichiers-actions';
import { sorteFichier, tailleLisible } from '@/lib/supports/format';

export interface PieceVue { index: number; nom: string; type: string; taille: number; etat: EtatPiece }

interface Props { mail: string; pieces: PieceVue[]; dossier: { id: string; titre: string } | null }

/** La pastille de la sorte de fichier : trois lettres, sobres. */
function Pastille({ nom, type }: { nom: string; type: string }) {
  const sorte = sorteFichier(nom, type);
  const court: Record<string, string> = { PDF: 'PDF', Image: 'IMG', Document: 'DOC', Tableur: 'XLS', Diaporama: 'PPT', Vidéo: 'VID', Audio: 'SON' };
  return <span className={`piece-pastille ${sorte === 'PDF' ? 'pdf' : sorte === 'Image' ? 'image' : ''}`} aria-hidden>{court[sorte] ?? sorte.slice(0, 3)}</span>;
}

/**
 * Les pièces jointes d'un mail : un toucher l'ouvre (PDF, image) ou la télécharge, « Ranger » en garde
 * une copie dans le dossier du mail. La boîte mail n'est jamais touchée.
 */
export function PiecesDuMail({ mail, pieces, dossier }: Props) {
  return (
    <ul className="pieces-mail" aria-label="Pièces jointes">
      {pieces.map((p) => <Piece key={`${p.nom}-${p.index}`} mail={mail} piece={p} dossier={dossier} />)}
    </ul>
  );
}

function Piece({ mail, piece: p, dossier }: { mail: string; piece: PieceVue; dossier: Props['dossier'] }) {
  const [rangee, rangerDeSuite] = useOptimistic(p.etat.rangee, (_: string | null, fichier: string) => fichier);
  const [enCours, demarrer] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const lien = `/courrier/${mail}/pieces/${p.index}`;
  const accessible = p.etat.accessible || (!!rangee && !enCours);

  const ranger = () => {
    setErreur(null);
    demarrer(async () => {
      rangerDeSuite('…');
      const r = await rangerPieceAction(mail, p.index);
      if (r.erreur) setErreur(r.erreur);
    });
  };

  const sousTitre = (
    <>
      {sorteFichier(p.nom, p.type)} · {tailleLisible(p.taille)}
      {erreur ? <span className="piece-raison piece-erreur">{erreur}</span> : !rangee && p.etat.raison ? <span className="piece-raison">{p.etat.raison}</span> : null}
    </>
  );

  const corps = (
    <>
      <Pastille nom={p.nom} type={p.type} />
      <span className="min-w-0 flex-1">
        <span className="piece-nom">{p.nom}</span>
        <span className="piece-meta">{sousTitre}</span>
      </span>
    </>
  );

  return (
    <li className="piece-mail">
      {accessible
        ? <a href={lien} target="_blank" rel="noopener" className="piece-ouvrir" title={`Ouvrir ${p.nom}`}>{corps}</a>
        : <span className="piece-ouvrir inactif">{corps}</span>}
      <span className="piece-actions">
        {accessible && (
          <a href={`${lien}?telecharger`} className="piece-action" aria-label={`Télécharger ${p.nom}`} title="Télécharger">
            <Icone nom="telecharger" className="size-[18px]" />
          </a>
        )}
        {enCours
          ? <span className="piece-ranger" aria-live="polite"><Icone nom="dossier" className="size-4" />Rangement…</span>
          : rangee && dossier
            ? (
              <Link href={`/dossiers/${dossier.id}`} className="piece-ranger rangee" title={`Dans « ${dossier.titre} »`} aria-label={`Rangée dans le dossier ${dossier.titre}`}>
                <Icone nom="coche" className="size-4" />Rangée
              </Link>
            )
            : p.etat.rangeable && (
              <button type="button" className="piece-ranger" onClick={ranger} title={dossier ? `Ranger dans « ${dossier.titre} »` : undefined}>
                <Icone nom="dossier" className="size-4" />Ranger
              </button>
            )}
      </span>
    </li>
  );
}
