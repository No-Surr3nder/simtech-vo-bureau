import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { FormulaireEvenement } from '@/components/agenda/FormulaireEvenement';
import { lireEvenement } from '@/lib/agenda/lecture';
import { exigerBureau } from '@/lib/membres/courant';
import { aujourdhuiParis } from '@/lib/taches/dates';
import { lireMembresActifs } from '@/lib/taches/lecture';

export const metadata: Metadata = { title: 'Modifier l’événement' };

export default async function ModifierEvenement({ params }: PageProps<'/agenda/[id]/modifier'>) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const moi = await exigerBureau();
  const [evenement, membres] = await Promise.all([lireEvenement(id), lireMembresActifs()]);
  if (!evenement) notFound();
  return (
    <div className="contenu contenu-formulaire">
      <Link href={`/agenda/${id}`} className="retour">‹ L’événement</Link>
      <h1 className="titre-page">Modifier</h1>
      <FormulaireEvenement membres={membres} moi={moi.id} aujourdhui={aujourdhuiParis()} evenement={evenement} />
    </div>
  );
}
