import 'server-only';
import { lireIdentite } from '@/lib/asso/lecture';
import { detailQuantite, montant, quantite } from '@/lib/devis/calcul';
import { lireFormationDuDossier } from '@/lib/devis/lecture';
import { lireClient, lireDossier } from '@/lib/dossiers/lecture';
import { fabriquerPdfFacture } from '@/lib/pdf/document';
import { datesFormation } from '@/lib/pdf/format';
import { pdfDeLaPiece, pourFichier } from '@/lib/pieces/archive';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { aujourdhuiParis } from '@/lib/taches/dates';
import { estFactureModifiable, type Facture } from './types';

export const nomDuPdfFacture = (f: Pick<Facture, 'numero'>, client: string) => `Facture-${f.numero ?? 'brouillon'}-${pourFichier(client)}.pdf`;

/** La facture en PDF : l'archive si elle est validée (empreinte vérifiée), sinon fabriquée à la demande. */
export async function pdfDeLaFacture(f: Facture): Promise<{ pdf: Buffer; nom: string; empreinte: string | null } | null> {
  const dossier = await lireDossier(f.dossier);
  if (!dossier?.client) return null;
  const nomClient = f.clientFige?.nom ?? dossier.client.nom;
  const supabase = await supabaseServeur();
  const fabriquer = async () => {
    const [vivant, identite, formation] = await Promise.all([
      f.clientFige ? Promise.resolve(null) : lireClient(dossier.client!.id), lireIdentite(), lireFormationDuDossier(dossier.id),
    ]);
    const c = f.clientFige
      ? { nom: f.clientFige.nom, service: f.clientFige.service, adresse: f.clientFige.adresse, codePostal: f.clientFige.code_postal, ville: f.clientFige.ville, siret: f.clientFige.siret, personnePublique: f.clientFige.personne_publique }
      : { nom: vivant!.nom, service: vivant!.service, adresse: vivant!.adresse, codePostal: vivant!.codePostal, ville: vivant!.ville, siret: vivant!.siret, personnePublique: vivant!.personnePublique };
    const dates = f.prestationDu ? datesFormation(f.prestationDu, f.prestationAu) : null;
    return fabriquerPdfFacture({
      numero: f.numero, objet: f.objet, date: f.emisLe ?? aujourdhuiParis(), validiteJours: 0, mentions: f.mentions, annexeDecharge: false,
      total: f.total, identite, brouillon: estFactureModifiable(f.statut), client: c,
      formation: dates ? [dates, formation?.lieu].filter(Boolean).join(' · ') : null,
      echeance: f.echeance, devisOrigine: f.devisNumero, engagement: f.engagement, codeService: f.codeService,
      lignes: f.lignes.map((l) => ({ libelle: l.libelle, precision: l.detail, quantite: detailQuantite(l), prix: l.prix, montant: montant(quantite(l), l.prix) })),
    });
  };
  const resultat = await pdfDeLaPiece({
    range: f.pdfChemin && f.pdfEmpreinte ? { chemin: f.pdfChemin, empreinte: f.pdfEmpreinte } : null,
    aRanger: f.numero && !estFactureModifiable(f.statut) ? `factures/${f.numero}.pdf` : null,
    fabriquer,
    noter: async (chemin, somme) => {
      const { error } = await supabase.rpc('archiver_pdf_facture', { p_id: f.id, p_chemin: chemin, p_empreinte: somme });
      if (error) throw new Error(`Archivage du PDF : ${error.message}`);
    },
  });
  return { ...resultat, nom: nomDuPdfFacture(f, nomClient) };
}
