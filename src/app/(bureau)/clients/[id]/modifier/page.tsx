import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { FormulaireClient } from '@/components/clients/FormulaireClient';
import { lireClient } from '@/lib/dossiers/lecture';
import { exigerBureau } from '@/lib/membres/courant';

export const metadata: Metadata = { title: 'Modifier le client' };

export default async function ModifierClient({ params }: PageProps<'/clients/[id]/modifier'>) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  await exigerBureau();
  const client = await lireClient(id);
  if (!client) notFound();
  return (
    <div className="contenu contenu-formulaire">
      <Link href={`/clients/${id}`} className="retour lg:hidden">‹ {client.nom}</Link>
      <h1 className="titre-page">Modifier le client</h1>
      <FormulaireClient client={client} />
    </div>
  );
}
