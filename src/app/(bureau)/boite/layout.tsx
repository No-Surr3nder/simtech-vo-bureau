import { Suspense } from 'react';
import Link from 'next/link';
import { ListeCourrier } from '@/components/courrier/ListeCourrier';
import { OngletsMessages } from '@/components/courrier/OngletsMessages';
import { Icone } from '@/components/Icone';
import { Panneaux } from '@/components/Panneaux';
import { compteurs, conversations, quandReleve } from '@/lib/courrier/format';
import { compterATraiter, lireCourrier, lireMaBoite } from '@/lib/courrier/lecture';
import { exigerBureau } from '@/lib/membres/courant';
import { aujourdhuiParis } from '@/lib/taches/dates';
import { BoutonNouveau } from '@/components/Elements';

export default function LayoutBoite({ children }: { children: React.ReactNode }) {
  return (
    <Panneaux liste={<Suspense fallback={<Chargement />}><Liste /></Suspense>}>
      {children}
    </Panneaux>
  );
}

async function Liste() {
  const moi = await exigerBureau();
  const [boite, aTraiter] = await Promise.all([lireMaBoite(moi.id), compterATraiter()]);
  const aujourdhui = aujourdhuiParis();
  const liste = boite ? conversations(await lireCourrier(moi.id)) : [];
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h1 className="titre-page">Messages</h1>
        <BoutonNouveau href="/boite/nouveau">Nouveau mail</BoutonNouveau>
      </div>
      <OngletsMessages actif="boite" aTraiter={aTraiter} mesATraiter={compteurs(liste, moi.id).a_traiter} />
      {!boite
        ? (
          <div className="carte mt-4 p-5">
            <p className="flex items-center gap-2 font-semibold"><Icone nom="cadenas" className="size-4" /> Ta boîte de l’asso, ici</p>
            <p className="mt-1 text-doux">Branche ton adresse prénom@ : tes mails arrivent ici, tu réponds depuis l’appli avec ton adresse. Toi seul les vois.</p>
            <Link href="/reglages/boite" className="bouton bouton-principal mt-4">Brancher ma boîte</Link>
          </div>
        )
        : (
          <>
            <p className="meta mt-3 inline-flex flex-wrap items-center gap-x-1.5">
              <Icone nom="cadenas" className="size-3.5" />
              {boite.adresse} · {boite.erreur
                ? <Link href="/reglages/boite" className="text-ambre">le dernier relevé n’a pas marché ›</Link>
                : boite.releveLe ? `relevée ${quandReleve(boite.releveLe, aujourdhui)}` : 'premier relevé dans les 5 minutes'} · visible par toi seul
            </p>
            <ListeCourrier conversations={liste} moi={moi.id} aujourdhui={aujourdhui} base="/boite" perso />
          </>
        )}
    </>
  );
}

function Chargement() {
  return (
    <div aria-busy="true" aria-label="Chargement de ta boîte">
      <div className="squelette h-8 w-36" />
      <div className="squelette mt-4 h-9 w-64" />
      <div className="squelette mt-6 h-56 w-full" />
    </div>
  );
}
