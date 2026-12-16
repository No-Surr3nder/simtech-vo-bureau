import { Suspense } from 'react';
import Link from 'next/link';
import { BarreLaterale, BarreOnglets } from '@/components/Navigation';
import { Annonces } from '@/components/Annonces';
import { EnregistrerService } from '@/components/HorsLigne';
import { Avatar } from '@/components/Elements';
import { EcouteMessages } from '@/components/messages/EcouteMessages';
import { PastilleAppli } from '@/components/notifications/PastilleAppli';
import { Recherche } from '@/components/recherche/Recherche';
import { exigerMembre } from '@/lib/membres/courant';
import { totalNonLus } from '@/lib/messages/lecture';
import { nombreNonLues } from '@/lib/notifications/lecture';
import { raccourcisPour } from '@/lib/recherche/raccourcis';
import { entreesPour, estDuBureau, libelleRole, ongletsPour, outilsPour } from '@/lib/roles';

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
  const [nonLus, nouveautes] = await Promise.all([totalNonLus(), nombreNonLues()]);
  const pastilles = nonLus > 0 ? { '/messages': nonLus } : {};
  return (
    <>
      <EcouteMessages moi={membre.id} />
      <EnregistrerService />
      <PastilleAppli nombre={nouveautes} />
      <Recherche raccourcis={raccourcisPour(membre.role)} />
      <BarreLaterale
        entrees={entreesPour(membre.role)}
        outils={outilsPour(membre.role)}
        pastilles={pastilles}
        nouveautes={nouveautes}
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
      <BarreOnglets onglets={ongletsPour(membre.role)} pastilles={pastilles} creer={estDuBureau(membre.role)} />
    </>
  );
}
