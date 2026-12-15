import type { Metadata } from 'next';
import Link from 'next/link';
import { FormulaireFrais } from '@/components/frais/FormulaireFrais';
import { prenomTresorier } from '@/lib/frais/lecture';
import { exigerMembre } from '@/lib/membres/courant';
import { jourParle } from '@/lib/sessions/format';
import { lireMesSessions } from '@/lib/sessions/lecture';
import { ajouterJours, aujourdhuiParis } from '@/lib/taches/dates';

export const metadata: Metadata = { title: 'Nouveau frais' };

export default async function NouveauFrais({ searchParams }: PageProps<'/frais/nouveau'>) {
  const moi = await exigerMembre();
  const aujourdhui = aujourdhuiParis();
  const [{ session }, sessions, tresorier] = await Promise.all([searchParams, lireMesSessions(), prenomTresorier()]);
  // Les sessions des deux derniers mois et de la semaine qui vient : celles qui ont pu coûter quelque chose.
  const proches = sessions.filter((s) => !s.annule && s.jour >= ajouterJours(aujourdhui, -60) && s.jour <= ajouterJours(aujourdhui, 7))
    .sort((a, b) => b.jour.localeCompare(a.jour))
    .map((s) => ({ id: s.id, titre: s.titre, quand: jourParle(s.jour, aujourdhui) }));
  const choisie = typeof session === 'string' && proches.some((s) => s.id === session) ? session : (proches.find((s) => s.quand === 'Aujourd’hui')?.id ?? null);
  return (
    <div className="contenu contenu-formulaire">
      <Link href="/frais" className="retour">‹ Mes frais</Link>
      <h1 className="titre-page mt-3">Nouveau frais</h1>
      <p className="mt-1 text-doux">Le ticket en photo, le montant, et c’est parti chez le trésorier.</p>
      <FormulaireFrais membre={moi.id} aujourdhui={aujourdhui} sessions={proches} sessionChoisie={choisie} tresorier={tresorier === moi.prenom ? null : tresorier} />
    </div>
  );
}
