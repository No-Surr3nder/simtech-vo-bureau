import { Suspense } from 'react';
import Link from 'next/link';
import { ListeTaches } from '@/components/taches/ListeTaches';
import { PanneauTaches } from '@/components/taches/PanneauTaches';
import { exigerMembre } from '@/lib/membres/courant';
import { estDuBureau } from '@/lib/roles';
import { aujourdhuiParis } from '@/lib/taches/dates';
import { lireTaches } from '@/lib/taches/lecture';

export default function LayoutTaches({ children }: { children: React.ReactNode }) {
  return (
    <PanneauTaches liste={<Suspense fallback={<ChargementListe />}><Liste /></Suspense>}>
      {children}
    </PanneauTaches>
  );
}

async function Liste() {
  const moi = await exigerMembre();
  const taches = await lireTaches({ avecFiniesRecentes: true });
  const bureau = estDuBureau(moi.role);
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h1 className="titre-page">Tâches</h1>
        {bureau && <Link href="/taches/nouvelle?retour=/taches" className="bouton bouton-principal bouton-petit">+ Nouvelle tâche</Link>}
      </div>
      <ListeTaches taches={taches} moi={moi.id} aujourdhui={aujourdhuiParis()} bureau={bureau} />
    </>
  );
}

function ChargementListe() {
  return (
    <div aria-busy="true" aria-label="Chargement des tâches">
      <div className="squelette h-8 w-32" />
      <div className="squelette mt-6 h-40 w-full" />
    </div>
  );
}
