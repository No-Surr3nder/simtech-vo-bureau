import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { VueDepense } from '@/components/depenses/VueDepense';
import { lienFacture, lireUneDepense } from '@/lib/depenses/lecture';
import { traiteLesFrais } from '@/lib/frais/lecture';
import { exigerBureau } from '@/lib/membres/courant';
import { aujourdhuiParis } from '@/lib/taches/dates';

export const metadata: Metadata = { title: 'Dépense' };

export default async function PageDepense({ params, searchParams }: PageProps<'/depenses/[id]'>) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const moi = await exigerBureau();
  const [depense, traite, { nouvelle }] = await Promise.all([lireUneDepense(id), traiteLesFrais(), searchParams]);
  if (!depense) notFound();
  const chemin = depense.justificatif;
  const [facture, aTelecharger] = chemin ? await Promise.all([lienFacture(chemin), lienFacture(chemin, true)]) : [null, null];
  return (
    <VueDepense depense={depense} aujourdhui={aujourdhuiParis()} facture={facture} aTelecharger={aTelecharger}
      peutCorriger={traite || depense.creePar.id === moi.id} nouvelle={nouvelle === '1'} />
  );
}
