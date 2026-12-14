import type { Metadata } from 'next';
import Link from 'next/link';
import { FormulaireEvenement } from '@/components/agenda/FormulaireEvenement';
import { SORTES, type SorteEvenement } from '@/lib/agenda/types';
import { exigerBureau } from '@/lib/membres/courant';
import { aujourdhuiParis } from '@/lib/taches/dates';
import { lireMembresActifs } from '@/lib/taches/lecture';

export const metadata: Metadata = { title: 'Nouvel événement' };

export default async function NouvelEvenement({ searchParams }: PageProps<'/agenda/nouveau'>) {
  const moi = await exigerBureau();
  const { sorte } = await searchParams;
  const initiale = SORTES.includes(sorte as SorteEvenement) ? (sorte as SorteEvenement) : 'reunion';
  const membres = await lireMembresActifs();
  return (
    <div className="contenu contenu-formulaire">
      <Link href="/agenda" className="retour lg:hidden">‹ Agenda</Link>
      <h1 className="titre-page">Nouvel événement</h1>
      <FormulaireEvenement membres={membres} moi={moi.id} aujourdhui={aujourdhuiParis()} sorteInitiale={initiale} />
    </div>
  );
}
