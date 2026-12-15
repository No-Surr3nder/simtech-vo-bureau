import type { Metadata } from 'next';
import { TitreSection } from '@/components/Elements';
import { Bibliotheque } from '@/components/supports/Bibliotheque';
import { EnvoyerSupport } from '@/components/supports/EnvoyerSupport';
import { exigerBureau } from '@/lib/membres/courant';
import { lireBibliotheque } from '@/lib/supports/lecture';

export const metadata: Metadata = { title: 'Documents' };

/** Documents : pour l'instant, la bibliothèque des supports de formation. */
export default async function Documents() {
  await exigerBureau();
  const supports = await lireBibliotheque();
  return (
    <div className="contenu contenu-etroit">
      <div className="flex items-end justify-between gap-4">
        <h1 className="titre-page">Documents</h1>
      </div>
      <TitreSection>Supports de formation <span className="sous-titre">50 Mo au plus par fichier</span></TitreSection>
      <Bibliotheque supports={supports} />
      <div className="mt-3"><EnvoyerSupport /></div>
      <p className="mt-8 text-sm text-doux">Statuts, comptes rendus et attestations arrivent ici à l’étape 5.</p>
    </div>
  );
}
