import type { Metadata } from 'next';
import { Mois } from '@/components/agenda/Mois';
import { lireEvenementsDuMois } from '@/lib/agenda/lecture';
import { exigerBureau } from '@/lib/membres/courant';
import { aujourdhuiParis } from '@/lib/taches/dates';

export const metadata: Metadata = { title: 'Agenda' };

/** Sur ordinateur, à droite de la liste : le mois, tant qu'aucun événement n'est ouvert. */
export default async function Agenda({ searchParams }: PageProps<'/agenda'>) {
  await exigerBureau();
  const { mois } = await searchParams;
  const aujourdhui = aujourdhuiParis();
  const premier = typeof mois === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(mois) ? `${mois}-01` : `${aujourdhui.slice(0, 7)}-01`;
  const [annee, m] = [Number(premier.slice(0, 4)), Number(premier.slice(5, 7))];
  const dernier = new Date(Date.UTC(annee, m, 0)).toISOString().slice(0, 10);
  const evenements = await lireEvenementsDuMois(premier, dernier);
  return (
    <div className="contenu">
      <div className="max-w-md">
        <Mois premier={premier} evenements={evenements} aujourdhui={aujourdhui} />
        <p className="mt-4 text-sm text-doux">Choisis un événement dans la liste pour voir qui vient.</p>
      </div>
    </div>
  );
}
