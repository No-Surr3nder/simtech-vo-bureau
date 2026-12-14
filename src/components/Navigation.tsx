'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icone } from './Icone';
import { estActive, type Entree } from '@/lib/roles';

/** Menu de gauche sur ordinateur. */
export function BarreLaterale({ entrees, pied }: { entrees: Entree[]; pied: React.ReactNode }) {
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
          </Link>
        ))}
      </nav>
      <div className="mt-auto">{pied}</div>
    </aside>
  );
}

/** Onglets du bas sur téléphone. */
export function BarreOnglets({ onglets }: { onglets: Entree[] }) {
  const chemin = usePathname();
  return (
    <nav aria-label="Menu principal" className="barre-onglets" style={{ gridTemplateColumns: `repeat(${onglets.length}, 1fr)` }}>
      {onglets.map((e) => e.central ? (
        <Link key={e.href} href={e.href} className="onglet onglet-central" aria-label={e.libelle}>
          <span className="rond"><Icone nom={e.icone} className="size-6" /></span>
        </Link>
      ) : (
        <Link key={e.href} href={e.href} className="onglet" aria-current={estActive(e.href, chemin) ? 'page' : undefined}>
          <Icone nom={e.icone} className="size-[22px]" />
          {e.libelle}
        </Link>
      ))}
    </nav>
  );
}
