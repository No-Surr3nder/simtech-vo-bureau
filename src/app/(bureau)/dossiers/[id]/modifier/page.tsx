import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { FormulaireDossier } from '@/components/dossiers/FormulaireDossier';
import { lireClients, lireDossier } from '@/lib/dossiers/lecture';
import { exigerBureau } from '@/lib/membres/courant';
import { lireMembresActifs } from '@/lib/taches/lecture';

export const metadata: Metadata = { title: 'Modifier le dossier' };

export default async function ModifierDossier({ params }: PageProps<'/dossiers/[id]/modifier'>) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const moi = await exigerBureau();
  const [dossier, clients, membres] = await Promise.all([lireDossier(id), lireClients(), lireMembresActifs()]);
  if (!dossier) notFound();
  return (
    <div className="contenu contenu-formulaire">
      <Link href={`/dossiers/${id}`} className="retour lg:hidden">‹ Le dossier</Link>
      <h1 className="titre-page">Modifier le dossier</h1>
      <FormulaireDossier clients={clients} membres={membres} moi={moi.id} dossier={dossier} />
    </div>
  );
}
