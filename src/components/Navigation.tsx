'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BoutonCreer } from './FeuilleCreer';
import { Icone } from './Icone';
import { estActive, type Entree } from '@/lib/roles';

/** Menu de gauche sur ordinateur. */
/** Les pastilles : un nombre à côté d'une entrée (messages non lus). */
type Pastilles = Partial<Record<string, number>>;
const libellePastille = (n: number) => (n > 99 ? '99+' : String(n));

export function BarreLaterale({ entrees, pied, pastilles = {} }: { entrees: Entree[]; pied: React.ReactNode; pastilles?: Pastilles }) {
  const chemin = usePathname();
  return (
    <aside className="barre-laterale">
      <Link href="/" className="marque">
        <span className="marque-s">S</span>
        <span><b>SimTech-VO</b><small>Bureau</small></span>
      </Link>
      <nav aria-label="Menu principal" className="flex flex-col gap-0.5">
        {entrees.map((e) => (
          <Link key={e.href} href={e.href} className="lien-menu" aria-current={estActive(e.href, chemin) ? 'page' : undefined}>
            <Icone nom={e.icone} />
            {e.libelle}
            {!!pastilles[e.href] && <span className="pastille-menu" aria-label={`${pastilles[e.href]} non lus`}>{libellePastille(pastilles[e.href]!)}</span>}
          </Link>
        ))}
      </nav>
      <div className="mt-auto">{pied}</div>
    </aside>
  );
}

/** Onglets du bas sur téléphone. */
export function BarreOnglets({ onglets, pastilles = {} }: { onglets: Entree[]; pastilles?: Pastilles }) {
  const chemin = usePathname();
  return (
    <nav aria-label="Menu principal" className="barre-onglets" style={{ gridTemplateColumns: `repeat(${onglets.length}, 1fr)` }}>
      {onglets.map((e) => e.central ? (
        <BoutonCreer key={e.href} libelle={e.libelle} />
      ) : (
        <Link key={e.href} href={e.href} className="onglet" aria-current={estActive(e.href, chemin) ? 'page' : undefined}>
          <span className="relative">
            <Icone nom={e.icone} className="size-[22px]" />
            {!!pastilles[e.href] && <span className="pastille-onglet" aria-label={`${pastilles[e.href]} non lus`}>{libellePastille(pastilles[e.href]!)}</span>}
          </span>
          {e.libelle}
        </Link>
      ))}
    </nav>
  );
}
