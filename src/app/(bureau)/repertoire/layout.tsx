import { Suspense } from 'react';
import Link from 'next/link';
import { Panneaux } from '@/components/Panneaux';
import { RetourPlus } from '@/components/RetourPlus';
import { ListeRepertoire } from '@/components/repertoire/ListeRepertoire';
import { exigerBureau } from '@/lib/membres/courant';
import { lireRepertoire } from '@/lib/repertoire/lecture';

/** Sur ordinateur : la liste à gauche, la fiche ouverte à droite. Sur téléphone : l'une ou l'autre. */
export default function LayoutRepertoire({ children }: { children: React.ReactNode }) {
  return (
    <Panneaux liste={<Suspense fallback={<ChargementListe />}><Liste /></Suspense>}>
      {children}
    </Panneaux>
  );
}

async function Liste() {
  await exigerBureau();
  const personnes = await lireRepertoire();
  return (
    <>
      <RetourPlus />
      <div className="flex items-center justify-between gap-3">
        <h1 className="titre-page">Répertoire</h1>
        <Link href="/repertoire/nouveau" className="bouton bouton-principal bouton-petit">Nouveau contact</Link>
      </div>
      <p className="meta mt-1">Clients, collègues, partenaires, marques : tous ceux à qui le bureau écrit.</p>
      <ListeRepertoire personnes={personnes} />
    </>
  );
}

function ChargementListe() {
  return (
    <div aria-busy="true" aria-label="Chargement du répertoire">
      <div className="squelette h-8 w-40" />
      <div className="squelette mt-6 h-10 w-full" />
      <div className="squelette mt-4 h-56 w-full" />
    </div>
  );
}
