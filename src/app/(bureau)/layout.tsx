import { Suspense } from 'react';
import Link from 'next/link';
import { BarreLaterale, BarreOnglets } from '@/components/Navigation';
import { Annonces } from '@/components/Annonces';
import { Avatar } from '@/components/Elements';
import { exigerMembre } from '@/lib/membres/courant';
import { entreesPour, libelleRole, ongletsPour } from '@/lib/roles';

export default function LayoutBureau({ children }: { children: React.ReactNode }) {
  return (
    <Annonces>
      <div className="cadre">
        <Suspense fallback={<aside className="barre-laterale" aria-hidden="true" />}>
          <Menus />
        </Suspense>
        <main className="principal">{children}</main>
      </div>
    </Annonces>
  );
}

async function Menus() {
  const membre = await exigerMembre();
  return (
    <>
      <BarreLaterale
        entrees={entreesPour(membre.role)}
        pied={
          <Link href="/reglages" className="pied-menu">
            <Avatar prenom={membre.prenom} />
            <span className="min-w-0">
              <b className="block truncate font-semibold">{membre.prenom}</b>
              <span className="block text-[12.5px] text-doux">{libelleRole(membre.role)} · Réglages</span>
            </span>
          </Link>
        }
      />
      <BarreOnglets onglets={ongletsPour(membre.role)} />
    </>
  );
}
