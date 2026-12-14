'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { participants, quandDansLaListe } from '@/lib/messages/format';
import type { Fil } from '@/lib/messages/types';

const initiales = (titre: string) => titre.split(/\s+/).filter(Boolean).slice(0, 2).map((m) => m[0]!.toUpperCase()).join('');

export function ListeFils({ fils, moi, aujourdhui }: { fils: Fil[]; moi: string; aujourdhui: string }) {
  const chemin = usePathname();
  return (
    <ul className="liste mt-4">
      {fils.map((f) => {
        const ouvert = chemin === `/messages/${f.id}`;
        const apercu = f.dernier ? `${f.dernier.auteur.id === moi ? 'Toi' : f.dernier.auteur.prenom} : ${f.dernier.texte}` : 'Pas encore de message';
        return (
          <li key={f.id} className={`ligne-fil ${ouvert ? 'selectionnee' : ''} ${f.nonLus ? 'non-lu' : ''}`}>
            <Link href={`/messages/${f.id}`} className="flex min-w-0 flex-1 items-start gap-3" aria-current={ouvert ? 'page' : undefined}>
              <span className={`pastille-fil ${f.general ? 'general' : ''}`} aria-hidden="true">{f.general ? 'S' : initiales(f.titre)}</span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <b className="truncate">{f.titre}</b>
                  {f.dernier && <time className="shrink-0 text-[12.5px] text-doux" dateTime={f.dernier.le}>{quandDansLaListe(f.dernier.le, aujourdhui)}</time>}
                </span>
                <span className="apercu">{apercu}</span>
                <span className="flex items-center gap-2 text-[12.5px] text-doux">
                  {participants(f.general, f.membres, moi)}
                  {f.nonLus > 0 && <span className="compteur" aria-label={`${f.nonLus} non lu${f.nonLus > 1 ? 's' : ''}`}>{f.nonLus}</span>}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
