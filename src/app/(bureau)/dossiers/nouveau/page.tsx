import type { Metadata } from 'next';
import Link from 'next/link';
import { FormulaireDossier } from '@/components/dossiers/FormulaireDossier';
import { lireClients } from '@/lib/dossiers/lecture';
import { exigerBureau } from '@/lib/membres/courant';
import { lireMembresActifs } from '@/lib/taches/lecture';

export const metadata: Metadata = { title: 'Nouveau dossier' };

export default async function NouveauDossier({ searchParams }: PageProps<'/dossiers/nouveau'>) {
  const moi = await exigerBureau();
  const { client } = await searchParams;
  const [clients, membres] = await Promise.all([lireClients(), lireMembresActifs()]);
  const initial = typeof client === 'string' && clients.some((c) => c.id === client) ? client : undefined;
  return (
    <div className="contenu contenu-formulaire">
      <Link href="/dossiers" className="retour lg:hidden">‹ Dossiers</Link>
      <h1 className="titre-page">Nouveau dossier</h1>
      <FormulaireDossier clients={clients} membres={membres} moi={moi.id} clientInitial={initial} />
    </div>
  );
}
