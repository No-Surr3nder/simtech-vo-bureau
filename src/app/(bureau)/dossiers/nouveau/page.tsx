import type { Metadata } from 'next';
import Link from 'next/link';
import { FormulaireDossier } from '@/components/dossiers/FormulaireDossier';
import { lireClients } from '@/lib/dossiers/lecture';
import { exigerBureau } from '@/lib/membres/courant';
import { lireMembresActifs } from '@/lib/taches/lecture';

export const metadata: Metadata = { title: 'Nouveau dossier' };

const texte = (v: string | string[] | undefined, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);

export default async function NouveauDossier({ searchParams }: PageProps<'/dossiers/nouveau'>) {
  const moi = await exigerBureau();
  const { client, titre, note } = await searchParams;
  const [clients, membres] = await Promise.all([lireClients(), lireMembresActifs()]);
  const initial = typeof client === 'string' && clients.some((c) => c.id === client) ? client : undefined;
  return (
    <div className="contenu contenu-formulaire">
      <Link href="/dossiers" className="retour lg:hidden">‹ Dossiers</Link>
      <h1 className="titre-page">Nouveau dossier</h1>
      <FormulaireDossier clients={clients} membres={membres} moi={moi.id} clientInitial={initial} titreInitial={texte(titre, 160)} noteInitiale={texte(note, 4000)} />
    </div>
  );
}
