import { Suspense } from 'react';
import Link from 'next/link';
import { ListeFils } from '@/components/messages/ListeFils';
import { Panneaux } from '@/components/Panneaux';
import { exigerMembre } from '@/lib/membres/courant';
import { lireFils } from '@/lib/messages/lecture';
import { estDuBureau } from '@/lib/roles';
import { aujourdhuiParis } from '@/lib/taches/dates';

export default function LayoutMessages({ children }: { children: React.ReactNode }) {
  return (
    <Panneaux liste={<Suspense fallback={<Chargement />}><Liste /></Suspense>}>
      {children}
    </Panneaux>
  );
}

async function Liste() {
  const moi = await exigerMembre();
  const fils = await lireFils();
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h1 className="titre-page">Messages</h1>
        {estDuBureau(moi.role) && <Link href="/messages/nouveau" className="bouton bouton-principal bouton-petit">+ Nouvelle discussion</Link>}
      </div>
      {fils.length === 0
        ? <p className="carte mt-5 p-4 text-doux">Aucune discussion pour l’instant : on t’ajoutera quand il y aura à se parler.</p>
        : <ListeFils fils={fils} moi={moi.id} aujourdhui={aujourdhuiParis()} />}
      {estDuBureau(moi.role) && <p className="aide mt-4">Les mails de l’asso (contact@) arriveront ici à l’étape 3.</p>}
    </>
  );
}

function Chargement() {
  return (
    <div aria-busy="true" aria-label="Chargement des messages">
      <div className="squelette h-8 w-36" />
      <div className="squelette mt-6 h-56 w-full" />
    </div>
  );
}
