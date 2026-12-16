import type { Metadata } from 'next';
import { TitreSection } from '@/components/Elements';
import { EnvoyerDocument } from '@/components/documents/EnvoyerDocument';
import { ListeDocuments } from '@/components/documents/ListeDocuments';
import { Bibliotheque } from '@/components/supports/Bibliotheque';
import { EnvoyerSupport } from '@/components/supports/EnvoyerSupport';
import { lireDocuments } from '@/lib/documents/lecture';
import { exigerBureau } from '@/lib/membres/courant';
import { lireBibliotheque } from '@/lib/supports/lecture';
import { aujourdhuiParis } from '@/lib/taches/dates';
import { RetourPlus } from '@/components/RetourPlus';

export const metadata: Metadata = { title: 'Documents' };

/** Documents : les papiers officiels de l'asso, puis la bibliothèque des supports de formation. */
export default async function Documents() {
  const moi = await exigerBureau();
  const [documents, supports] = await Promise.all([lireDocuments(), lireBibliotheque()]);
  return (
    <div className="contenu contenu-etroit">
      <RetourPlus />
      <h1 className="titre-page">Documents</h1>
      <p className="mt-1 text-doux">Statuts, comptes rendus, attestations : les papiers de l’asso, pour le bureau.</p>
      <div className="mt-4"><EnvoyerDocument /></div>
      <ListeDocuments documents={documents} aujourdhui={aujourdhuiParis()} admin={moi.estAdmin} />
      <TitreSection>Supports de formation <span className="sous-titre">50 Mo au plus par fichier</span></TitreSection>
      <Bibliotheque supports={supports} />
      <div className="mt-3"><EnvoyerSupport /></div>
    </div>
  );
}
