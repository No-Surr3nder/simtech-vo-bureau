import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { FichePersonne } from '@/components/repertoire/FichePersonne';
import { exigerBureau } from '@/lib/membres/courant';
import { nomComplet } from '@/lib/repertoire/format';
import { lireEchanges, lirePersonne } from '@/lib/repertoire/lecture';
import { aujourdhuiParis } from '@/lib/taches/dates';

export async function generateMetadata({ params }: PageProps<'/repertoire/[id]'>): Promise<Metadata> {
  const { id } = await params;
  const p = z.uuid().safeParse(id).success ? await lirePersonne(id) : null;
  return { title: p ? nomComplet(p) : 'Répertoire' };
}

export default async function PagePersonne({ params }: PageProps<'/repertoire/[id]'>) {
  await exigerBureau();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const personne = await lirePersonne(id);
  if (!personne) notFound();
  const echanges = personne.email ? await lireEchanges(personne.email) : [];
  return (
    <div className="contenu detail-tache detail-personne">
      <FichePersonne personne={personne} echanges={echanges} aujourdhui={aujourdhuiParis()} />
    </div>
  );
}
