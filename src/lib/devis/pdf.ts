import 'server-only';
import { lireDecharge, lireIdentite } from '@/lib/asso/lecture';
import { lireClient, lireDossier } from '@/lib/dossiers/lecture';
import { fabriquerPdfDevis, type PdfDevis } from '@/lib/pdf/document';
import { datesFormation } from '@/lib/pdf/format';
import { pdfDeLaPiece, pourFichier } from '@/lib/pieces/archive';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { aujourdhuiParis } from '@/lib/taches/dates';
import { detailQuantite, montant, quantite } from './calcul';
import { texteFormationDevis } from './deplacement';
import { lireFormationDuDossier } from './lecture';
import { estModifiable, type Devis } from './types';

export { PdfAltere } from '@/lib/pieces/archive';

export const nomDuPdf = (devis: Pick<Devis, 'numero'>, client: string) => `Devis-${devis.numero ?? 'brouillon'}-${pourFichier(client)}.pdf`;

/** Tout ce que le PDF affiche. Pour un devis validé, le client est celui figé à la validation. */
async function contenu(devis: Devis): Promise<PdfDevis | null> {
  const dossier = await lireDossier(devis.dossier);
  if (!dossier?.client) return null;
  const [vivant, identite, decharge, formation] = await Promise.all([
    devis.clientFige ? Promise.resolve(null) : lireClient(dossier.client.id), lireIdentite(), lireDecharge(), lireFormationDuDossier(dossier.id),
  ]);
  const f = devis.clientFige;
  const client = f
    ? { nom: f.nom, service: f.service, adresse: f.adresse, codePostal: f.code_postal, ville: f.ville, siret: f.siret, personnePublique: f.personne_publique }
    : vivant && { nom: vivant.nom, service: vivant.service, adresse: vivant.adresse, codePostal: vivant.codePostal, ville: vivant.ville, siret: vivant.siret, personnePublique: vivant.personnePublique };
  if (!client) return null;
  const dates = formation ? `${datesFormation(formation.jour, formation.jourFin)}${formation.aConfirmer ? ' (à confirmer)' : ''}` : null;
  // Le lieu tapé dans le devis, sinon celui de la formation à l'agenda.
  const lieu = devis.lieu ?? formation?.lieu ?? null;
  return {
    numero: devis.numero, objet: devis.objet, date: devis.emisLe ?? aujourdhuiParis(), validiteJours: devis.validiteJours,
    mentions: devis.mentions, annexeDecharge: devis.annexeDecharge, total: devis.total, identite, decharge,
    brouillon: estModifiable(devis.statut), client,
    formation: texteFormationDevis(dates, lieu),
    lignes: devis.lignes.map((l) => ({ libelle: l.libelle, precision: l.detail, quantite: detailQuantite(l), prix: l.prix, montant: montant(quantite(l), l.prix) })),
    accueil: { structure: [client.nom, client.service].filter(Boolean).join(' · '), site: lieu, dates },
  };
}

/**
 * Le PDF d'un devis. Brouillon : fabriqué à la demande. Validé : rangé une fois pour toutes dans
 * le tiroir privé « pieces », puis toujours resservi tel quel, après contrôle de son empreinte.
 */
export async function pdfDuDevis(devis: Devis): Promise<{ pdf: Buffer; nom: string; empreinte: string | null } | null> {
  const nomClient = devis.clientFige?.nom ?? (await lireDossier(devis.dossier))?.client?.nom ?? 'client';
  const props = devis.pdfChemin ? null : await contenu(devis);
  if (!devis.pdfChemin && !props) return null;
  const supabase = await supabaseServeur();
  const resultat = await pdfDeLaPiece({
    range: devis.pdfChemin && devis.pdfEmpreinte ? { chemin: devis.pdfChemin, empreinte: devis.pdfEmpreinte } : null,
    aRanger: devis.numero && !estModifiable(devis.statut) ? `devis/${devis.numero}.pdf` : null,
    fabriquer: () => fabriquerPdfDevis(props!),
    noter: async (chemin, somme) => {
      const { error } = await supabase.rpc('archiver_pdf_devis', { p_id: devis.id, p_chemin: chemin, p_empreinte: somme });
      if (error) throw new Error(`Archivage du PDF : ${error.message}`);
    },
  });
  return { ...resultat, nom: nomDuPdf(devis, nomClient) };
}
