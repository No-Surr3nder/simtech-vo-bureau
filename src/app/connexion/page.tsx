import Image from 'next/image';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import { ConnexionAvecCle } from '@/components/cles/ConnexionAvecCle';
import { OublierHorsLigne } from '@/components/HorsLigne';

export const metadata: Metadata = { title: 'Connexion' };

const RAISONS: Record<string, string> = {
  acces: 'Ton accès au Bureau n’est pas ou plus ouvert. Demande à un administrateur.',
  sortie: 'Tu es déconnecté.',
};

export default function PageConnexion({ searchParams }: PageProps<'/connexion'>) {
  return (
    <main className="grid min-h-dvh place-items-center px-6 py-10">
      <div className="w-full max-w-sm">
        <Image src="/icon.svg" alt="" width={64} height={64} className="mx-auto mb-5 size-16 rounded-[18px] shadow-[0_8px_24px_rgb(0_0_0/0.18)]" unoptimized priority />
        <h1 className="text-center text-2xl font-bold tracking-tight">Bureau SimTech-VO</h1>
        <p className="mb-7 mt-2 text-center text-doux">Pour les membres et les formateurs de l’asso.</p>
        <Suspense fallback={null}>
          <Raison searchParams={searchParams} />
        </Suspense>
        <ConnexionAvecCle />
        <OublierHorsLigne />
      </div>
    </main>
  );
}

/**
 * La raison d'une sortie vient de l'adresse : lue à la requête, à part du formulaire, pour ne
 * jamais le remonter (ce qu'on a déjà tapé reste).
 */
async function Raison({ searchParams }: Pick<PageProps<'/connexion'>, 'searchParams'>) {
  const { raison } = await searchParams;
  const message = typeof raison === 'string' ? RAISONS[raison] : undefined;
  return message ? <p className="alerte mb-3">{message}</p> : null;
}
