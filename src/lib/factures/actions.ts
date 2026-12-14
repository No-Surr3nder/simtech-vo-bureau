'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { UNITES } from '@/lib/devis/types';
import { adresseAsso, envoyerMail, gabaritClient } from '@/lib/mail';
import { membreCourant } from '@/lib/membres/courant';
import { pousserApres } from '@/lib/notifications/pousser';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { lireFacture } from './lecture';
import { pdfDeLaFacture } from './pdf';

export interface Resultat { erreur?: string; total?: number | null; numero?: string | null }

const MESSAGES: Record<string, string> = {
  '42501': 'C’est un membre qui suit le dossier (ou un administrateur) qui s’occupe de la facture.',
  BT001: 'Ce devis a déjà sa facture.',
  BT002: 'Cette facture est validée : elle ne se modifie plus. Une erreur se corrige par un avoir.',
  BT004: 'Le deuxième avis vient d’un autre membre du bureau.',
  BT006: 'Pas possible à cette étape de la facture.',
  P0002: 'Cette facture n’existe plus.',
  '22023': 'Une valeur ne passe pas : vérifie les dates et les lignes.',
  '23514': 'Une valeur ne passe pas : 1 à 99 stagiaires, 1 à 30 jours, la fin après le début.',
};
const messageErreur = (code?: string) => (code && MESSAGES[code]) || 'Ça n’a pas marché. Réessaie dans un instant.';
const id = z.uuid();
const jour = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable();

/** « Préparer la facture » : depuis le devis accepté, lignes et prix recopiés. */
export async function creerFactureAction(devis: string): Promise<Resultat> {
  if (!id.safeParse(devis).success) return { erreur: 'Ce devis n’existe plus.' };
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.rpc('creer_facture', { p_devis: devis });
  if (error) {
    console.error('Nouvelle facture', error);
    return { erreur: error.code === 'BT006' ? 'Une facture se prépare depuis un devis accepté.' : messageErreur(error.code) };
  }
  redirect(`/factures/${data as string}`);
}

const schemaFacture = z.object({
  objet: z.string().trim().min(1, 'Dis en quelques mots l’objet de la facture.').max(300),
  prestationDu: jour, prestationAu: jour,
  engagement: z.string().trim().max(50, 'Le numéro d’engagement fait 50 caractères au plus.'),
  codeService: z.string().trim().max(100),
  mentions: z.string().trim().max(1000),
  lignes: z.array(z.object({
    code: z.string().regex(/^[A-Z0-9-]{2,30}$/).nullable(),
    libelle: z.string().trim().min(1, 'Donne un intitulé à chaque ligne.').max(200),
    detail: z.string().trim().max(300),
    unite: z.enum(UNITES),
    stagiaires: z.number().int().min(1).max(99).nullable(),
    jours: z.number().int().min(1).max(30).nullable(),
    quantite: z.number().positive().max(9999),
    prix: z.number().min(0).max(999_999).nullable(),
  })).max(30, 'Trente lignes au plus.'),
});
export type DonneesFacture = z.input<typeof schemaFacture>;

export async function enregistrerFactureAction(facture: string, donnees: DonneesFacture): Promise<Resultat> {
  if (!id.safeParse(facture).success) return { erreur: messageErreur('P0002') };
  const lu = schemaFacture.safeParse(donnees);
  if (!lu.success) return { erreur: lu.error.issues[0]?.message ?? 'Vérifie les champs.' };
  if (lu.data.prestationDu && lu.data.prestationAu && lu.data.prestationAu < lu.data.prestationDu) return { erreur: 'La fin de la prestation vient après son début.' };
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.rpc('enregistrer_facture', {
    p_id: facture, p_objet: lu.data.objet, p_prestation_du: lu.data.prestationDu, p_prestation_au: lu.data.prestationAu ?? lu.data.prestationDu,
    p_engagement: lu.data.engagement, p_code_service: lu.data.codeService, p_mentions: lu.data.mentions, p_lignes: lu.data.lignes,
  });
  if (error) {
    console.error('Enregistrement d’une facture', error);
    return { erreur: messageErreur(error.code) };
  }
  refresh();
  return { total: data === null ? null : Number(data) };
}

/** Premier avis (le responsable), puis second (un autre membre) : numéro, échéance, PDF rangé. */
export async function donnerAvisFactureAction(facture: string): Promise<Resultat> {
  if (!id.safeParse(facture).success) return { erreur: messageErreur('P0002') };
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.rpc('donner_avis_facture', { p_id: facture });
  if (error) {
    console.error('Avis sur une facture', error);
    return { erreur: error.code === 'BT003' ? `${error.message}.` : error.code === '42501' ? 'Le premier avis est celui d’un membre qui suit le dossier.' : messageErreur(error.code) };
  }
  const numero = (data as string | null) ?? null;
  if (numero) {
    try {
      const validee = await lireFacture(facture);
      if (validee) await pdfDeLaFacture(validee);
    } catch (erreur) {
      console.error('Rangement du PDF après validation', erreur);
    }
  }
  pousserApres();
  refresh();
  return { numero };
}

export async function retirerAvisFactureAction(facture: string): Promise<Resultat> {
  if (!id.safeParse(facture).success) return { erreur: messageErreur('P0002') };
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('retirer_avis_facture', { p_id: facture });
  if (error) return { erreur: error.code === '22023' ? 'Le second avis est déjà donné : la facture est validée.' : messageErreur(error.code) };
  refresh();
  return {};
}

const schemaEnvoi = z.object({
  a: z.email('Cette adresse ne semble pas valide.'),
  message: z.string().trim().min(1, 'Écris quelques mots au client.').max(4000),
  copieMoi: z.boolean(),
});

/** Envoie la facture validée depuis l'adresse de l'asso, PDF archivé joint, copie cachée dans sa boîte. */
export async function envoyerFactureAction(facture: string, donnees: z.input<typeof schemaEnvoi>): Promise<Resultat> {
  if (!id.safeParse(facture).success) return { erreur: messageErreur('P0002') };
  const lu = schemaEnvoi.safeParse({ ...donnees, a: donnees.a.trim().toLowerCase() });
  if (!lu.success) return { erreur: lu.error.issues[0]?.message ?? 'Vérifie le mail.' };
  const moi = await membreCourant();
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi.' };
  const supabase = await supabaseServeur();
  const droit = await supabase.rpc('exiger_envoi_facture', { p_id: facture });
  if (droit.error) return { erreur: messageErreur(droit.error.code) };
  const validee = await lireFacture(facture);
  if (!validee?.numero) return { erreur: messageErreur('BT006') };
  let piece: Awaited<ReturnType<typeof pdfDeLaFacture>> = null;
  try {
    piece = await pdfDeLaFacture(validee);
  } catch (erreur) {
    console.error('PDF pour l’envoi', erreur);
  }
  if (!piece) return { erreur: 'Le PDF n’a pas pu être préparé. Rien n’est parti : réessaie dans un instant.' };
  try {
    await envoyerMail({
      a: lu.data.a, sujet: `Facture ${validee.numero} · SimTech-VO`, texte: lu.data.message, html: gabaritClient(lu.data.message),
      nomExpediteur: 'SimTech-VO', copiesCachees: [adresseAsso(), lu.data.copieMoi ? moi.email : undefined].filter((x): x is string => !!x),
      pieces: [{ nom: piece.nom, contenu: piece.pdf, type: 'application/pdf' }],
    });
  } catch (erreur) {
    console.error('Envoi d’une facture', erreur);
    return { erreur: 'Le mail n’est pas parti. Rien n’a changé : réessaie dans un instant.' };
  }
  const { error } = await supabase.rpc('marquer_facture_envoyee', { p_id: facture, p_par: 'mail', p_a: lu.data.a });
  if (error) {
    console.error('Facture marquée envoyée', error);
    return { erreur: 'Le mail est parti, mais la facture n’est pas marquée envoyée. Touche « Je l’ai envoyée autrement ».' };
  }
  refresh();
  return {};
}

/** Déposée sur Chorus Pro, ou envoyée par un autre chemin. */
export async function marquerFactureEnvoyeeAction(facture: string, par: 'chorus' | 'autre'): Promise<Resultat> {
  if (!id.safeParse(facture).success || !['chorus', 'autre'].includes(par)) return { erreur: messageErreur('P0002') };
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('marquer_facture_envoyee', { p_id: facture, p_par: par, p_a: null });
  if (error) {
    console.error('Facture marquée envoyée', error);
    return { erreur: messageErreur(error.code) };
  }
  refresh();
  return {};
}

/** Payée : la date du virement, et en quelques mots comment. Le dossier passe à « Payé ». */
export async function marquerFacturePayeeAction(facture: string, le: string, paiement: string): Promise<Resultat> {
  if (!id.safeParse(facture).success) return { erreur: messageErreur('P0002') };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(le)) return { erreur: 'Donne la date du paiement.' };
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('marquer_facture_payee', { p_id: facture, p_le: le, p_paiement: paiement.slice(0, 200) });
  if (error) {
    console.error('Facture payée', error);
    return { erreur: error.code === '22023' ? 'La date du paiement est aujourd’hui au plus tard.' : messageErreur(error.code) };
  }
  pousserApres();
  refresh();
  return {};
}
