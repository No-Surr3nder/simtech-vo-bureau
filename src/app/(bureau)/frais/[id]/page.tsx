import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { VueFrais } from '@/components/frais/VueFrais';
import { lienJustificatif, lireUnFrais, traiteLesFrais } from '@/lib/frais/lecture';
import { exigerMembre } from '@/lib/membres/courant';
import { estDuBureau } from '@/lib/roles';
import { aujourdhuiParis } from '@/lib/taches/dates';

export const metadata: Metadata = { title: 'Frais' };

export default async function PageFrais({ params, searchParams }: PageProps<'/frais/[id]'>) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const moi = await exigerMembre();
  const [frais, traite, { envoye }] = await Promise.all([lireUnFrais(id), traiteLesFrais(), searchParams]);
  if (!frais) notFound();
  const chemin = frais.justificatif;
  const [justificatif, aTelecharger] = chemin ? await Promise.all([lienJustificatif(chemin), lienJustificatif(chemin, true)]) : [null, null];
  return (
    <VueFrais frais={frais} moi={moi.id} aujourdhui={aujourdhuiParis()} traite={traite} justificatif={justificatif} aTelecharger={aTelecharger}
      bureau={estDuBureau(moi.role)} envoye={envoye === '1' && frais.membre.id === moi.id && (frais.etat === 'envoye' || frais.etat === 'don')} />
  );
}
