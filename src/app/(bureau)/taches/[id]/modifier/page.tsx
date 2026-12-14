import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { FormulaireTache } from '@/components/taches/FormulaireTache';
import { exigerBureau } from '@/lib/membres/courant';
import { aujourdhuiParis } from '@/lib/taches/dates';
import { lireMembresActifs, lireTache } from '@/lib/taches/lecture';

export const metadata: Metadata = { title: 'Modifier la tâche' };

export default async function ModifierTache({ params }: PageProps<'/taches/[id]/modifier'>) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const moi = await exigerBureau();
  const [tache, membres] = await Promise.all([lireTache(id), lireMembresActifs()]);
  if (!tache) notFound();
  return (
    <div className="contenu contenu-formulaire">
      <Link href={`/taches/${id}`} className="retour">‹ La tâche</Link>
      <h1 className="titre-page">Modifier la tâche</h1>
      <FormulaireTache membres={membres} moi={moi.id} aujourdhui={aujourdhuiParis()} tache={tache} retour="/taches" />
    </div>
  );
}
