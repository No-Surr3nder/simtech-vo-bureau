import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import { FormulaireDepense } from '@/components/depenses/FormulaireDepense';
import { lireFournisseurs, lireUneDepense } from '@/lib/depenses/lecture';
import { traiteLesFrais } from '@/lib/frais/lecture';
import { exigerBureau } from '@/lib/membres/courant';
import { aujourdhuiParis } from '@/lib/taches/dates';

export const metadata: Metadata = { title: 'Corriger une dépense' };

/** Corriger une dépense (montant, date, fournisseur…) : la compta contre-passe l'ancienne écriture et en passe une nouvelle. */
export default async function CorrigerDepense({ params }: PageProps<'/depenses/[id]/modifier'>) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const moi = await exigerBureau();
  const [depense, fournisseurs, traite] = await Promise.all([lireUneDepense(id), lireFournisseurs(), traiteLesFrais()]);
  if (!depense) notFound();
  if (!traite && depense.creePar.id !== moi.id) redirect(`/depenses/${id}`);
  return (
    <div className="contenu contenu-formulaire">
      <Link href={`/depenses/${id}`} className="retour">‹ La dépense</Link>
      <h1 className="titre-page mt-3">Corriger la dépense</h1>
      <p className="mt-1 text-doux">La compta annule l’ancienne écriture et passe la nouvelle : tout reste tracé.</p>
      <FormulaireDepense aujourdhui={aujourdhuiParis()} fournisseurs={fournisseurs} depense={depense} />
    </div>
  );
}
