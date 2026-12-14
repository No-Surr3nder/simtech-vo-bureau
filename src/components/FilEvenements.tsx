import Link from 'next/link';
import { Avatar } from '@/components/Elements';
import { jourEtMois } from '@/lib/taches/dates';
import type { EvenementFil } from '@/lib/taches/fil';

/** Un fil en phrases (tâche, dossier) : les gestes du journal, et les mots du bureau avec leur auteur. */
export function FilEvenements({ evenements, moi, aujourdhui, vide = 'Rien pour l’instant.' }: { evenements: EvenementFil[]; moi: { prenom: string }; aujourdhui: string; vide?: string }) {
  return (
    <ul className="liste">
      {evenements.length === 0 && <li className="ligne text-doux">{vide}</li>}
      {evenements.map((e) => (
        <li key={e.cle} className="evenement">
          {e.mot && e.auteur ? <Avatar prenom={e.titre === 'Toi' ? moi.prenom : e.titre} taille="size-7" /> : <span className="point-fil" aria-hidden="true" />}
          <span className="min-w-0 flex-1">
            <span className="flex justify-between gap-3">
              {e.lien ? <Link href={e.lien} className="font-semibold hover:underline">{e.titre} ›</Link> : <b className="font-semibold">{e.titre}</b>}
              <time className="shrink-0 text-[12.5px] text-doux" dateTime={e.le}>{jourEtMois(e.le.slice(0, 10), aujourdhui)}</time>
            </span>
            {e.texte && <span className={`block whitespace-pre-line ${e.lien ? 'line-clamp-2 text-doux' : 'text-texte'}`}>{e.texte}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
