import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { FormulaireEvenement } from '@/components/agenda/FormulaireEvenement';
import { lireEvenement } from '@/lib/agenda/lecture';
import { lireDossiers } from '@/lib/dossiers/lecture';
import { exigerBureau } from '@/lib/membres/courant';
import { aujourdhuiParis } from '@/lib/taches/dates';
import { lireMembresActifs } from '@/lib/taches/lecture';

export const metadata: Metadata = { title: 'Modifier l’événement' };

export default async function ModifierEvenement({ params }: PageProps<'/agenda/[id]/modifier'>) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const moi = await exigerBureau();
  const [evenement, membres, dossiers] = await Promise.all([lireEvenement(id), lireMembresActifs(), lireDossiers()]);
  if (!evenement) notFound();
  // Les dossiers ouverts, et celui de l'événement même s'il est clos : modifier ne le détache jamais.
  const choix = dossiers.filter((d) => !d.closLe || d.id === evenement.dossier)
    .map((d) => ({ id: d.id, nom: d.client ? `${d.client.nom} · ${d.titre}` : d.titre }));
  return (
    <div className="contenu contenu-formulaire">
      <Link href={`/agenda/${id}`} className="retour">‹ L’événement</Link>
      <h1 className="titre-page">Modifier</h1>
      <FormulaireEvenement membres={membres} moi={moi.id} aujourdhui={aujourdhuiParis()} evenement={evenement} dossiers={choix} />
    </div>
  );
}
