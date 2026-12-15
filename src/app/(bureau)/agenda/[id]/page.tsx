import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { VueEvenement } from '@/components/agenda/VueEvenement';
import { lireEvenement, lirePresences } from '@/lib/agenda/lecture';
import { lireReglesDeplacement } from '@/lib/deplacement/lecture';
import { lireNomDossier } from '@/lib/dossiers/lecture';
import { exigerBureau } from '@/lib/membres/courant';
import { lireEquipe } from '@/lib/sessions/lecture';
import { lireBibliotheque, lireSupportsDeFormation } from '@/lib/supports/lecture';
import { aujourdhuiParis } from '@/lib/taches/dates';
import { lireMembresActifs } from '@/lib/taches/lecture';

export const metadata: Metadata = { title: 'Événement' };

export default async function PageEvenement({ params }: PageProps<'/agenda/[id]'>) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const moi = await exigerBureau();
  const [evenement, presences, membres, regles] = await Promise.all([lireEvenement(id), lirePresences([id]), lireMembresActifs(), lireReglesDeplacement()]);
  if (!evenement) notFound();
  const formation = evenement.sorte === 'formation';
  const [dossier, equipe, choisis, bibliotheque] = await Promise.all([
    evenement.dossier ? lireNomDossier(evenement.dossier) : null,
    formation ? lireEquipe(id) : null,
    formation ? lireSupportsDeFormation(id) : [],
    formation ? lireBibliotheque() : [],
  ]);
  return (
    <VueEvenement evenement={evenement} presences={presences} bureau={membres.filter((m) => !m.formateur)}
      moi={{ id: moi.id, prenom: moi.prenom }} aujourdhui={aujourdhuiParis()} regles={regles} dossier={dossier}
      equipe={equipe} membres={membres} supports={formation ? { choisis, bibliotheque } : null} />
  );
}
