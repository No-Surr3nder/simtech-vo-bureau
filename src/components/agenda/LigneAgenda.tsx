import Link from 'next/link';
import { blocJour } from '@/lib/agenda/format';
import type { ElementAgenda } from '@/lib/agenda/regroupement';
import { Pastille } from './Pastille';

/** Une ligne de l'agenda : le jour à gauche, le titre, l'horaire, et la sorte à droite. */
export function LigneAgenda({ element, aujourdhui, selectionnee = false, pastille = true }: { element: ElementAgenda; aujourdhui: string; selectionnee?: boolean; pastille?: boolean }) {
  // Un événement commencé avant aujourd'hui (une absence) s'affiche à la date du jour.
  const jour = blocJour(element.jour < aujourdhui ? aujourdhui : element.jour);
  return (
    <li className={`ligne-agenda ${selectionnee ? 'selectionnee' : ''} ${element.annule ? 'annule' : ''} ${element.aConfirmer ? 'provisoire' : ''}`}>
      <Link href={element.href} className="flex min-w-0 flex-1 items-center gap-3.5" aria-current={selectionnee ? 'page' : undefined}>
        <span className="bloc-jour" aria-hidden="true"><small>{jour.semaine}</small><b>{jour.numero}</b></span>
        <span className="min-w-0 flex-1">
          <span className="titre-agenda block truncate font-semibold">{element.titre}</span>
          {element.sous && <span className="block truncate text-sm text-doux">{element.sous}</span>}
        </span>
        {pastille && <Pastille sorte={element.sorte} aConfirmer={element.aConfirmer} />}
      </Link>
    </li>
  );
}
