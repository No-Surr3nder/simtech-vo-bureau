import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { VueTache } from '@/components/taches/VueTache';
import { lireNomDossier } from '@/lib/dossiers/lecture';
import { exigerMembre } from '@/lib/membres/courant';
import { estDuBureau } from '@/lib/roles';
import { aujourdhuiParis } from '@/lib/taches/dates';
import { filDeTache } from '@/lib/taches/fil';
import { lireFil, lireMembresActifs, lireTache } from '@/lib/taches/lecture';

export const metadata: Metadata = { title: 'Tâche' };

export default async function PageTache({ params }: PageProps<'/taches/[id]'>) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const moi = await exigerMembre();
  const [tache, fil, membres] = await Promise.all([lireTache(id), lireFil(id), lireMembresActifs()]);
  if (!tache) notFound();
  const aujourdhui = aujourdhuiParis();
  const prenoms = new Map(membres.map((m) => [m.id, m.prenom]));
  const evenements = filDeTache(fil.journal, fil.mots, prenoms, moi.id, aujourdhui);
  const dossier = tache.dossier && estDuBureau(moi.role) ? await lireNomDossier(tache.dossier) : null;
  return <VueTache tache={tache} evenements={evenements} moi={{ id: moi.id, prenom: moi.prenom }} bureau={estDuBureau(moi.role)} aujourdhui={aujourdhui} dossier={dossier} />;
}
