'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { BoutonCreer } from './FeuilleCreer';
import { BoutonChercher } from './recherche/Recherche';
import { libelleNonLues } from '@/lib/notifications/format';
import { Icone } from './Icone';
import { estActive, montrerCreer, type Entree } from '@/lib/roles';

/** Menu de gauche sur ordinateur. */
/** Les pastilles : un nombre à côté d'une entrée (messages non lus). */
type Pastilles = Partial<Record<string, number>>;
const libellePastille = (n: number) => (n > 99 ? '99+' : String(n));

export function BarreLaterale({ entrees, outils = [], pied, pastilles = {}, nouveautes = 0 }: { entrees: Entree[]; outils?: Entree[]; pied: React.ReactNode; pastilles?: Pastilles; nouveautes?: number }) {
  const chemin = usePathname();
  const liste = useRef<HTMLDivElement>(null);
  // Sur un petit écran, l'entrée de la page ouverte reste visible dans le menu.
  useEffect(() => {
    liste.current?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' });
  }, [chemin]);
  return (
    <aside className="barre-laterale">
      <div className="flex flex-none items-start justify-between">
        <Link href="/" className="marque">
          <Image src="/icon.svg" alt="" width={28} height={28} className="marque-s" unoptimized priority />
          <span><b>SimTech-VO</b><small>Bureau</small></span>
        </Link>
        <Link href="/activite" className="cloche cloche-menu" aria-label={`Activité : ${libelleNonLues(nouveautes)}`} aria-current={chemin === '/activite' ? 'page' : undefined}>
          <Icone nom="cloche" className="size-[19px]" />
          {nouveautes > 0 && <span className="cloche-nombre" aria-hidden="true">{libellePastille(nouveautes)}</span>}
        </Link>
      </div>
      <BoutonChercher className="mb-3 flex-none" />
      <div ref={liste} className="menu-defilant">
        <nav aria-label="Menu principal" className="flex flex-col gap-0.5">
          {entrees.map((e) => (
            <Link key={e.href} href={e.href} className="lien-menu" aria-current={estActive(e.href, chemin) ? 'page' : undefined}>
              <Icone nom={e.icone} />
              {e.libelle}
              {!!pastilles[e.href] && <span className="pastille-menu" aria-label={`${pastilles[e.href]} non lus`}>{libellePastille(pastilles[e.href]!)}</span>}
            </Link>
          ))}
        </nav>
        {outils.length > 0 && (
          <nav aria-label="Outils" className="menu-outils flex flex-col gap-0.5">
            <p className="titre-menu">Outils</p>
            {outils.map((e) => (
              <Link key={e.href} href={e.href} className="lien-menu" aria-current={estActive(e.href, chemin) ? 'page' : undefined}>
                <Icone nom={e.icone} />
                {e.libelle}
              </Link>
            ))}
          </nav>
        )}
      </div>
      <div className="menu-pied">{pied}</div>
    </aside>
  );
}

/** Onglets du bas sur téléphone, tous de même largeur ; « Créer » flotte au-dessus, sur les listes. */
export function BarreOnglets({ onglets, pastilles = {}, creer = false }: { onglets: Entree[]; pastilles?: Pastilles; creer?: boolean }) {
  const chemin = usePathname();
  return (
    <>
    {creer && montrerCreer(chemin) && <BoutonCreer libelle="Créer" />}
    <nav aria-label="Menu principal" className="barre-onglets" style={{ gridTemplateColumns: `repeat(${onglets.length}, 1fr)` }}>
      {onglets.map((e) => (
        <Link key={e.href} href={e.href} className="onglet" aria-current={estActive(e.href, chemin, true) ? 'page' : undefined}>
          <span className="relative">
            <Icone nom={e.icone} className="size-[22px]" />
            {!!pastilles[e.href] && <span className="pastille-onglet" aria-label={`${pastilles[e.href]} non lus`}>{libellePastille(pastilles[e.href]!)}</span>}
          </span>
          {e.libelle}
        </Link>
      ))}
    </nav>
    </>
  );
}
