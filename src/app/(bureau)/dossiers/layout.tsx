import { Suspense } from 'react';
import Link from 'next/link';
import { ListeDossiers } from '@/components/dossiers/ListeDossiers';
import { Panneaux } from '@/components/Panneaux';
import { lireDossiers } from '@/lib/dossiers/lecture';
import { exigerBureau } from '@/lib/membres/courant';
import { aujourdhuiParis } from '@/lib/taches/dates';
import { BoutonNouveau } from '@/components/Elements';

export default function LayoutDossiers({ children }: { children: React.ReactNode }) {
  return (
    <Panneaux liste={<Suspense fallback={<ChargementListe />}><Liste /></Suspense>}>
      {children}
    </Panneaux>
  );
}

async function Liste() {
  const moi = await exigerBureau();
  const dossiers = await lireDossiers();
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h1 className="titre-page">Dossiers</h1>
        <BoutonNouveau href="/dossiers/nouveau">Nouveau dossier</BoutonNouveau>
      </div>
      <p className="meta mt-1">Du premier mail au paiement · <Link href="/clients" className="font-semibold text-encre">Clients ›</Link></p>
      <ListeDossiers dossiers={dossiers} moi={moi.id} aujourdhui={aujourdhuiParis()} />
    </>
  );
}

function ChargementListe() {
  return (
    <div aria-busy="true" aria-label="Chargement des dossiers">
      <div className="squelette h-8 w-36" />
      <div className="squelette mt-6 h-56 w-full" />
    </div>
  );
}
