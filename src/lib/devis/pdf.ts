import 'server-only';
import { createHash } from 'node:crypto';
import { lireDecharge, lireIdentite } from '@/lib/asso/lecture';
import { lireClient, lireDossier } from '@/lib/dossiers/lecture';
import { fabriquerPdfDevis, type PdfDevis } from '@/lib/pdf/document';
import { datesFormation } from '@/lib/pdf/format';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { aujourdhuiParis } from '@/lib/taches/dates';
import { detailQuantite, montant, quantite } from './calcul';
import { lireFormationDuDossier } from './lecture';
import { estModifiable, type Devis } from './types';

const TIROIR = 'pieces';

/** Le PDF rangé ne correspond plus à son empreinte : on ne le sert pas, on le signale. */
export class PdfAltere extends Error {}

const empreinte = (pdf: Buffer) => createHash('sha256').update(pdf).digest('hex');
/** Un nom de fichier sans accents ni espaces : « Devis-D-2026-001-SDIS-77.pdf ». */
const pourFichier = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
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
  return {
    numero: devis.numero, objet: devis.objet, date: devis.emisLe ?? aujourdhuiParis(), validiteJours: devis.validiteJours,
    mentions: devis.mentions, annexeDecharge: devis.annexeDecharge, total: devis.total, identite, decharge,
    brouillon: estModifiable(devis.statut), client,
    formation: dates ? [dates, formation?.lieu].filter(Boolean).join(' · ') : null,
    lignes: devis.lignes.map((l) => ({ libelle: l.libelle, precision: l.detail, quantite: detailQuantite(l), prix: l.prix, montant: montant(quantite(l), l.prix) })),
    accueil: { structure: [client.nom, client.service].filter(Boolean).join(' · '), site: formation?.lieu ?? null, dates },
  };
}

/**
 * Le PDF d'un devis. Brouillon : fabriqué à la demande. Validé : rangé une fois pour toutes dans
 * le tiroir privé « pieces », puis toujours resservi tel quel, après contrôle de son empreinte.
 */
export async function pdfDuDevis(devis: Devis): Promise<{ pdf: Buffer; nom: string; empreinte: string | null } | null> {
  const supabase = await supabaseServeur();
  const nomClient = devis.clientFige?.nom ?? (await lireDossier(devis.dossier))?.client?.nom ?? 'client';
  const nom = nomDuPdf(devis, nomClient);

  if (devis.pdfChemin && devis.pdfEmpreinte) {
    const { data, error } = await supabase.storage.from(TIROIR).download(devis.pdfChemin);
    if (error || !data) throw new Error(`Lecture du PDF archivé : ${error?.message ?? 'vide'}`);
    const pdf = Buffer.from(await data.arrayBuffer());
    if (empreinte(pdf) !== devis.pdfEmpreinte) throw new PdfAltere(`Empreinte du PDF ${devis.pdfChemin} différente`);
    return { pdf, nom, empreinte: devis.pdfEmpreinte };
  }

  const props = await contenu(devis);
  if (!props) return null;
  let pdf = await fabriquerPdfDevis(props);
  if (!devis.numero || estModifiable(devis.statut)) return { pdf, nom, empreinte: null };

  // Validé, pas encore rangé : on le range. Si un essai précédent l'a déjà déposé, on garde celui-là.
  const chemin = `devis/${devis.numero}.pdf`;
  const depot = await supabase.storage.from(TIROIR).upload(chemin, pdf, { contentType: 'application/pdf', upsert: false });
  if (depot.error) {
    const existant = await supabase.storage.from(TIROIR).download(chemin);
    if (existant.error || !existant.data) throw new Error(`Rangement du PDF : ${depot.error.message}`);
    pdf = Buffer.from(await existant.data.arrayBuffer());
  }
  const somme = empreinte(pdf);
  const { error } = await supabase.rpc('archiver_pdf_devis', { p_id: devis.id, p_chemin: chemin, p_empreinte: somme });
  if (error) throw new Error(`Archivage du PDF : ${error.message}`);
  return { pdf, nom, empreinte: somme };
}
