import { Suspense } from 'react';
import Link from 'next/link';
import { ListeCourrier } from '@/components/courrier/ListeCourrier';
import { OngletsMessages } from '@/components/courrier/OngletsMessages';
import { Panneaux } from '@/components/Panneaux';
import { compteurs, conversations, quandReleve } from '@/lib/courrier/format';
import { compterATraiter, lireCourrier, lireDernierReleve } from '@/lib/courrier/lecture';
import { exigerBureau } from '@/lib/membres/courant';
import { aujourdhuiParis } from '@/lib/taches/dates';

export default function LayoutCourrier({ children }: { children: React.ReactNode }) {
  return (
    <Panneaux liste={<Suspense fallback={<Chargement />}><Liste /></Suspense>}>
      {children}
    </Panneaux>
  );
}

async function Liste() {
  const moi = await exigerBureau();
  const [mails, releve, mesATraiter] = await Promise.all([lireCourrier(), lireDernierReleve(), compterATraiter(moi.id)]);
  const aujourdhui = aujourdhuiParis();
  const liste = conversations(mails);
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h1 className="titre-page">Messages</h1>
        <Link href="/courrier/nouveau" className="bouton bouton-secondaire bouton-petit">Nouveau mail</Link>
      </div>
      <OngletsMessages actif="courrier" aTraiter={compteurs(liste, moi.id).a_traiter} mesATraiter={mesATraiter} />
      <p className="meta mt-3">
        {!releve
          ? 'Le relevé de contact@ démarre bientôt : les mails arriveront ici.'
          : releve.erreur
            ? <span className="text-ambre">Le dernier relevé n’a pas marché. Les mails reviendront au prochain.</span>
            : releve.releveLe
              ? `contact@ · relevé ${quandReleve(releve.releveLe, aujourdhui)}, toutes les 5 minutes`
              : 'Premier relevé en cours…'}
      </p>
      <ListeCourrier conversations={liste} moi={moi.id} aujourdhui={aujourdhui} />
    </>
  );
}

function Chargement() {
  return (
    <div aria-busy="true" aria-label="Chargement du courrier">
      <div className="squelette h-8 w-36" />
      <div className="squelette mt-4 h-9 w-64" />
      <div className="squelette mt-6 h-56 w-full" />
    </div>
  );
}
