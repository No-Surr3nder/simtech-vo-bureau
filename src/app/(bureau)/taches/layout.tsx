import { Suspense } from 'react';
import Link from 'next/link';
import { ListeTaches } from '@/components/taches/ListeTaches';
import { Panneaux } from '@/components/Panneaux';
import { exigerMembre } from '@/lib/membres/courant';
import { estDuBureau } from '@/lib/roles';
import { aujourdhuiParis } from '@/lib/taches/dates';
import { lireTaches } from '@/lib/taches/lecture';
import { BoutonNouveau } from '@/components/Elements';

export default function LayoutTaches({ children }: { children: React.ReactNode }) {
  return (
    <Panneaux liste={<Suspense fallback={<ChargementListe />}><Liste /></Suspense>}>
      {children}
    </Panneaux>
  );
}

async function Liste() {
  const moi = await exigerMembre();
  const taches = await lireTaches({ avecFiniesRecentes: true });
  const bureau = estDuBureau(moi.role);
  return (
    <>
      <Link href="/" className="retour lg:hidden">‹ Accueil</Link>
      <div className="flex items-center justify-between gap-3">
        <h1 className="titre-page">Tâches</h1>
        {bureau && <BoutonNouveau href="/taches/nouvelle?retour=/taches">Nouvelle tâche</BoutonNouveau>}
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
