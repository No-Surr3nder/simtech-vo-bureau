import 'server-only';
import { lireIdentite } from '@/lib/asso/lecture';
import { detailQuantite, montant, quantite } from '@/lib/devis/calcul';
import { lireClient, lireDossier } from '@/lib/dossiers/lecture';
import { fabriquerPdfAvoir } from '@/lib/pdf/document';
import { pdfDeLaPiece, pourFichier } from '@/lib/pieces/archive';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { aujourdhuiParis } from '@/lib/taches/dates';
import type { Avoir } from './types';

export const nomDuPdfAvoir = (a: Pick<Avoir, 'numero'>, client: string) => `Avoir-${a.numero ?? 'brouillon'}-${pourFichier(client)}.pdf`;

/** Les montants d'un avoir s'écrivent en négatif (0 reste 0). */
const negatif = (n: number | null) => (n === null || n === 0 ? n : -n);

/** L'avoir en PDF : l'archive s'il est validé (empreinte vérifiée), sinon fabriqué à la demande. */
export async function pdfDeLAvoir(a: Avoir): Promise<{ pdf: Buffer; nom: string; empreinte: string | null } | null> {
  const dossier = await lireDossier(a.dossier);
  if (!dossier?.client) return null;
  const nomClient = a.clientFige?.nom ?? dossier.client.nom;
  const supabase = await supabaseServeur();
  const fabriquer = async () => {
    const [vivant, identite] = await Promise.all([a.clientFige ? Promise.resolve(null) : lireClient(dossier.client!.id), lireIdentite()]);
    const c = a.clientFige
      ? { nom: a.clientFige.nom, service: a.clientFige.service, adresse: a.clientFige.adresse, codePostal: a.clientFige.code_postal, ville: a.clientFige.ville, siret: a.clientFige.siret, personnePublique: a.clientFige.personne_publique }
      : { nom: vivant!.nom, service: vivant!.service, adresse: vivant!.adresse, codePostal: vivant!.codePostal, ville: vivant!.ville, siret: vivant!.siret, personnePublique: vivant!.personnePublique };
    return fabriquerPdfAvoir({
      numero: a.numero, objet: `Annulation de la facture ${a.factureNumero ?? ''} · ${a.factureObjet}`, date: a.emisLe ?? aujourdhuiParis(),
      validiteJours: 0, mentions: null, annexeDecharge: false, total: negatif(a.total), identite, brouillon: a.statut === 'premier_avis', client: c,
      formation: null, factureOrigine: { numero: a.factureNumero, date: a.factureEmiseLe }, motif: a.motif,
      lignes: a.lignes.map((l) => ({ libelle: l.libelle, precision: l.detail, quantite: detailQuantite(l), prix: l.prix, montant: negatif(montant(quantite(l), l.prix)) })),
    });
  };
  const resultat = await pdfDeLaPiece({
    range: a.pdfChemin && a.pdfEmpreinte ? { chemin: a.pdfChemin, empreinte: a.pdfEmpreinte } : null,
    aRanger: a.numero && a.statut !== 'premier_avis' ? `avoirs/${a.numero}.pdf` : null,
    fabriquer,
    noter: async (chemin, somme) => {
      const { error } = await supabase.rpc('archiver_pdf_avoir', { p_id: a.id, p_chemin: chemin, p_empreinte: somme });
      if (error) throw new Error(`Archivage du PDF : ${error.message}`);
    },
  });
  return { ...resultat, nom: nomDuPdfAvoir(a, nomClient) };
}
