import 'server-only';
import { Document, renderToBuffer } from '@react-pdf/renderer';
import { PageDecharge } from './PageDecharge';
import { PagePiece, type PropsPiece } from './PagePiece';
import { enregistrerPolices } from './polices';
import type { Decharge } from './types';

export interface PdfDevis extends PropsPiece {
  decharge: Decharge | null;
  /** Pour la décharge : la structure qui accueille, le site et les dates. */
  accueil: { structure: string | null; site: string | null; dates: string | null };
}

/** Le devis en PDF, avec la décharge en page 2 si elle est jointe. */
export async function fabriquerPdfDevis(p: PdfDevis): Promise<Buffer> {
  enregistrerPolices();
  const titre = p.numero ? `Devis ${p.numero}` : `Devis (brouillon) · ${p.client.nom}`;
  return renderToBuffer(
    <Document title={titre} author="SimTech-VO" subject={p.objet} creator="Bureau SimTech-VO" producer="Bureau SimTech-VO" language="fr-FR">
      <PagePiece {...p} sorte="devis" />
      {p.annexeDecharge && p.decharge && (
        <PageDecharge decharge={p.decharge} identite={p.identite} devis={p.numero} accueil={p.accueil} brouillon={p.brouillon} />
      )}
    </Document>,
  );
}

/** La facture en PDF : une page (pas de décharge, pas de signatures). */
export async function fabriquerPdfFacture(p: PropsPiece): Promise<Buffer> {
  enregistrerPolices();
  const titre = p.numero ? `Facture ${p.numero}` : `Facture (brouillon) · ${p.client.nom}`;
  return renderToBuffer(
    <Document title={titre} author="SimTech-VO" subject={p.objet} creator="Bureau SimTech-VO" producer="Bureau SimTech-VO" language="fr-FR">
      <PagePiece {...p} sorte="facture" />
    </Document>,
  );
}

/** L'avoir en PDF : une page, la facture qu'il annule, son motif, les montants en négatif. */
export async function fabriquerPdfAvoir(p: PropsPiece): Promise<Buffer> {
  enregistrerPolices();
  const titre = p.numero ? `Avoir ${p.numero}` : `Avoir (brouillon) · ${p.client.nom}`;
  return renderToBuffer(
    <Document title={titre} author="SimTech-VO" subject={p.objet} creator="Bureau SimTech-VO" producer="Bureau SimTech-VO" language="fr-FR">
      <PagePiece {...p} sorte="avoir" />
    </Document>,
  );
}
