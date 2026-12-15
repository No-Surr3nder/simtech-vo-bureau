import { SORTES_DOCUMENT, type Document, type SorteDocument } from './types';

/** Les documents rangés par rayon, les plus récents d'abord ; les rayons vides ne s'affichent pas. */
export function parRayon(documents: Document[]): { sorte: SorteDocument; documents: Document[] }[] {
  const date = (d: Document) => d.le ?? d.ajouteLe.slice(0, 10);
  return SORTES_DOCUMENT.map((sorte) => ({
    sorte,
    documents: documents.filter((d) => d.sorte === sorte).sort((a, b) => date(b).localeCompare(date(a)) || a.titre.localeCompare(b.titre, 'fr')),
  })).filter((r) => r.documents.length > 0);
}
