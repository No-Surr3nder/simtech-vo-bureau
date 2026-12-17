import type { Metadata } from 'next';
import { VueRegistre } from '@/components/compta/VueRegistre';
import { contexteCompta } from '@/lib/compta/contexte';
import { lireRegistre } from '@/lib/pieces/lecture-registre';

export const metadata: Metadata = { title: 'Pièces · Compta' };

/** Le registre des pièces : devis, factures et avoirs numérotés de l'année, leur contrôle, l'archive des PDF. */
export default async function Pieces({ searchParams }: PageProps<'/compta/pieces'>) {
  const { annee } = await searchParams;
  const { exercices, exercice, aujourdhui } = await contexteCompta(annee);
  const voulue = Number(typeof annee === 'string' ? annee : NaN);
  const an = exercice?.annee ?? (Number.isInteger(voulue) && voulue >= 2026 ? voulue : Number(aujourdhui.slice(0, 4)));
  const { pieces, controles } = await lireRegistre(an);
  return <VueRegistre annee={an} exercice={exercice} exercices={exercices} pieces={pieces} controles={controles} />;
}
