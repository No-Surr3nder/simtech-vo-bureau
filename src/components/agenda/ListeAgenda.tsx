'use client';

import { usePathname } from 'next/navigation';
import type { Periode } from '@/lib/agenda/regroupement';
import { LigneAgenda } from './LigneAgenda';

export function ListeAgenda({ periodes, aujourdhui }: { periodes: Periode[]; aujourdhui: string }) {
  const chemin = usePathname();
  if (periodes.length === 0) {
    return <p className="carte mt-5 p-4 text-doux">Rien de prévu pour l’instant. Ajoute la prochaine réunion ou formation.</p>;
  }
  return periodes.map((p) => (
    <section key={p.titre}>
      <h2 className="titre-groupe">{p.titre}{p.sous && <small>{p.sous}</small>}</h2>
      <ul className="liste">
        {p.elements.map((e) => <LigneAgenda key={e.cle} element={e} aujourdhui={aujourdhui} selectionnee={chemin === e.href} />)}
      </ul>
    </section>
  ));
}
