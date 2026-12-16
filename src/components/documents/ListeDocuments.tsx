import { TitreSection } from '@/components/Elements';
import { BoutonTelecharger } from '@/components/BoutonTelecharger';
import { Icone } from '@/components/Icone';
import { SupprimerPourDeBon } from '@/components/SupprimerPourDeBon';
import { retirerDocumentAction } from '@/lib/documents/actions';
import { parRayon } from '@/lib/documents/format';
import { RAYONS, type Document } from '@/lib/documents/types';
import { sorteFichier, tailleLisible } from '@/lib/supports/format';
import { jourEtMois } from '@/lib/taches/dates';

/** Les documents officiels, rangés par rayon. Un administrateur peut en retirer un. */
export function ListeDocuments({ documents, aujourdhui, admin }: { documents: Document[]; aujourdhui: string; admin: boolean }) {
  const rayons = parRayon(documents);
  if (rayons.length === 0) {
    return <p className="carte mt-6 p-4 text-doux">Pas encore de document. Ajoute les statuts, le dernier compte rendu, l’attestation d’assurance : tout le bureau les retrouvera ici, sur le téléphone comme à l’ordinateur.</p>;
  }
  return rayons.map((r) => (
    <section key={r.sorte}>
      <TitreSection>{RAYONS[r.sorte]}</TitreSection>
      <ul className="liste">
        {r.documents.map((d) => (
          <li key={d.id} className="ligne ligne-support">
            <span className="icone-support" aria-hidden="true"><Icone nom="document" /></span>
            <a href={`/documents/${d.id}`} target="_blank" rel="noopener" className="min-w-0">
              <span className="block truncate font-semibold">{d.titre}</span>
              <span className="block text-sm text-doux">{[d.le ? jourEtMois(d.le, aujourdhui) : null, sorteFichier(d.nomFichier, d.typeMime), tailleLisible(d.taille)].filter(Boolean).join(' · ')}</span>
            </a>
            <span className="actions-support">
              <BoutonTelecharger href={`/documents/${d.id}?telecharger`} nom={d.titre} />
              {admin && <SupprimerPourDeBon quoi="ce document" explication="Le fichier est effacé du Bureau." supprimer={retirerDocumentAction.bind(null, d.id)} discret />}
            </span>
          </li>
        ))}
      </ul>
    </section>
  ));
}
