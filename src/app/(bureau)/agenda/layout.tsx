import { Suspense } from 'react';
import Link from 'next/link';
import { ListeAgenda } from '@/components/agenda/ListeAgenda';
import { Panneaux } from '@/components/Panneaux';
import { lireEvenementsAVenir, lirePresences } from '@/lib/agenda/lecture';
import { elementsAVenir, parPeriode } from '@/lib/agenda/regroupement';
import { exigerBureau } from '@/lib/membres/courant';
import { aujourdhuiParis } from '@/lib/taches/dates';
import { lireTaches } from '@/lib/taches/lecture';
import { BoutonNouveau } from '@/components/Elements';

export default function LayoutAgenda({ children }: { children: React.ReactNode }) {
  return (
    <Panneaux liste={<Suspense fallback={<Chargement />}><Liste /></Suspense>}>
      {children}
    </Panneaux>
  );
}

async function Liste() {
  const moi = await exigerBureau();
  const [evenements, taches] = await Promise.all([lireEvenementsAVenir(), lireTaches()]);
  const presences = await lirePresences(evenements.map((e) => e.id));
  const aujourdhui = aujourdhuiParis();
  const periodes = parPeriode(elementsAVenir(evenements, taches, presences, moi.id, aujourdhui), aujourdhui);
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h1 className="titre-page">Agenda</h1>
        <BoutonNouveau href="/agenda/nouveau">Nouvel événement</BoutonNouveau>
      </div>
      <Link href="/agenda/calendrier" className="lien-calendrier">Dans le calendrier de ton téléphone ›</Link>
      <ListeAgenda periodes={periodes} aujourdhui={aujourdhui} />
    </>
  );
}

function Chargement() {
  return (
    <div aria-busy="true" aria-label="Chargement de l’agenda">
      <div className="squelette h-8 w-32" />
      <div className="squelette mt-6 h-48 w-full" />
    </div>
  );
}
