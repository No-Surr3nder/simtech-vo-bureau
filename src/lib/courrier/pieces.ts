import 'server-only';
import { z } from 'zod';
import { pdfDuDevis } from '@/lib/devis/pdf';
import { lireDevis } from '@/lib/devis/lecture';
import { pdfDeLaFacture } from '@/lib/factures/pdf';
import { lireFacture } from '@/lib/factures/lecture';
import { supabaseServeur } from '@/lib/supabase/serveur';

const id = z.uuid();

export interface PieceJointe { sorte: 'devis' | 'facture'; id: string; libelle: string; premierEnvoi: boolean; nom: string; contenu: Buffer }

/**
 * Les pièces à joindre, lues avec les droits de la personne : du même dossier que la conversation,
 * numérotées, et leur PDF archivé (empreinte vérifiée). Une pièce pas encore envoyée demande le droit
 * de l'envoyer (un membre qui suit le dossier) : la joindre, c'est l'envoyer.
 */
export async function lirePiecesJointes(cles: string[], dossier: string | null): Promise<PieceJointe[] | { erreur: string }> {
  if (cles.length === 0) return [];
  if (!dossier || cles.length > 5) return { erreur: 'Ces pièces ne sont pas celles du dossier de ce mail.' };
  const supabase = await supabaseServeur();
  const pieces: PieceJointe[] = [];
  for (const cle of [...new Set(cles)]) {
    const [sorte, pieceId] = cle.split(':');
    if (!pieceId || !id.safeParse(pieceId).success) return { erreur: 'Pièce inconnue.' };
    if (sorte === 'devis') {
      const d = await lireDevis(pieceId);
      if (!d?.numero || d.dossier !== dossier || !['valide', 'envoye', 'accepte'].includes(d.statut)) return { erreur: 'Ce devis ne peut pas être joint.' };
      if (d.statut === 'valide') {
        const droit = await supabase.rpc('exiger_envoi_devis', { p_id: d.id });
        if (droit.error) return { erreur: `Le devis ${d.numero} n’est pas encore envoyé : c’est un membre qui suit le dossier qui l’envoie.` };
      }
      const pdf = await pdfDuDevis(d);
      if (!pdf) return { erreur: `Le PDF du devis ${d.numero} n’a pas pu être préparé.` };
      pieces.push({ sorte: 'devis', id: d.id, libelle: `Devis ${d.numero}`, premierEnvoi: d.statut === 'valide', nom: pdf.nom, contenu: pdf.pdf });
    } else if (sorte === 'facture') {
      const f = await lireFacture(pieceId);
      if (!f?.numero || f.dossier !== dossier || !['validee', 'envoyee', 'payee'].includes(f.statut)) return { erreur: 'Cette facture ne peut pas être jointe.' };
      if (f.statut === 'validee') {
        const droit = await supabase.rpc('exiger_envoi_facture', { p_id: f.id });
        if (droit.error) return { erreur: `La facture ${f.numero} n’est pas encore envoyée : c’est un membre qui suit le dossier qui l’envoie.` };
      }
      const pdf = await pdfDeLaFacture(f);
      if (!pdf) return { erreur: `Le PDF de la facture ${f.numero} n’a pas pu être préparé.` };
      pieces.push({ sorte: 'facture', id: f.id, libelle: `Facture ${f.numero}`, premierEnvoi: f.statut === 'validee', nom: pdf.nom, contenu: pdf.pdf });
    } else {
      return { erreur: 'Pièce inconnue.' };
    }
  }
  return pieces;
}
