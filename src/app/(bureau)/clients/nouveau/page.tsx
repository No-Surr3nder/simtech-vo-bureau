import type { Metadata } from 'next';
import Link from 'next/link';
import { FormulaireClient } from '@/components/clients/FormulaireClient';
import { exigerBureau } from '@/lib/membres/courant';

export const metadata: Metadata = { title: 'Nouveau client' };

export default async function NouveauClient() {
  await exigerBureau();
  return (
    <div className="contenu contenu-formulaire">
      <Link href="/clients" className="retour lg:hidden">‹ Clients</Link>
      <h1 className="titre-page">Nouveau client</h1>
      <FormulaireClient />
    </div>
  );
}
