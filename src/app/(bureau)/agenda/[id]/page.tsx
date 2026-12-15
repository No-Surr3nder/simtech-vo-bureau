import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { VueEvenement } from '@/components/agenda/VueEvenement';
import { lireEvenement, lirePresences } from '@/lib/agenda/lecture';
import { lireReglesDeplacement } from '@/lib/deplacement/lecture';
import { lireNomDossier } from '@/lib/dossiers/lecture';
import { exigerBureau } from '@/lib/membres/courant';
import { lireEquipe } from '@/lib/sessions/lecture';
import { aujourdhuiParis } from '@/lib/taches/dates';
import { lireMembresActifs } from '@/lib/taches/lecture';

export const metadata: Metadata = { title: 'Événement' };

export default async function PageEvenement({ params }: PageProps<'/agenda/[id]'>) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const moi = await exigerBureau();
  const [evenement, presences, membres, regles] = await Promise.all([lireEvenement(id), lirePresences([id]), lireMembresActifs(), lireReglesDeplacement()]);
  if (!evenement) notFound();
  const [dossier, equipe] = await Promise.all([
    evenement.dossier ? lireNomDossier(evenement.dossier) : null,
    evenement.sorte === 'formation' ? lireEquipe(id) : null,
  ]);
  return (
    <VueEvenement evenement={evenement} presences={presences} bureau={membres.filter((m) => !m.formateur)}
      moi={{ id: moi.id, prenom: moi.prenom }} aujourdhui={aujourdhuiParis()} regles={regles} dossier={dossier}
      equipe={equipe} membres={membres} />
  );
}
