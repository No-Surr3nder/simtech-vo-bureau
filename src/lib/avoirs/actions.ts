'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { adresseAsso, envoyerMail, gabaritClient } from '@/lib/mail';
import { membreCourant } from '@/lib/membres/courant';
import { pousserApres } from '@/lib/notifications/pousser';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { lireAvoir } from './lecture';
import { pdfDeLAvoir } from './pdf';

export interface Resultat { erreur?: string; numero?: string | null }

const MESSAGES: Record<string, string> = {
  '42501': 'C’est un membre qui suit le dossier (ou un administrateur) qui s’en occupe.',
  BT001: 'Cette facture a déjà son avoir.',
  BT002: 'Cet avoir est déjà validé.',
  BT004: 'Le deuxième avis vient d’un autre membre du bureau.',
  BT006: 'Pas possible à cette étape.',
  P0002: 'Cet avoir n’existe plus.',
};
const messageErreur = (code?: string) => (code && MESSAGES[code]) || 'Ça n’a pas marché. Réessaie dans un instant.';
const id = z.uuid();
const motif = z.string().trim().min(3, 'Dis en quelques mots pourquoi la facture est annulée.').max(500, 'Le motif fait 500 caractères au plus.');

/** « Annuler par un avoir » : préparé par le responsable, c'est son premier avis. */
export async function creerAvoirAction(facture: string, texte: string): Promise<Resultat> {
  if (!id.safeParse(facture).success) return { erreur: 'Cette facture n’existe plus.' };
  const lu = motif.safeParse(texte);
  if (!lu.success) return { erreur: lu.error.issues[0]?.message ?? 'Vérifie le motif.' };
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.rpc('creer_avoir', { p_facture: facture, p_motif: lu.data });
  if (error) {
    console.error('Nouvel avoir', error);
    return { erreur: error.code === 'BT006' ? 'Seule une facture validée s’annule par un avoir.' : messageErreur(error.code) };
  }
  pousserApres();
  redirect(`/avoirs/${data as string}`);
}

/** « Annuler » : retirer son avoir tant que le second avis n'est pas donné. */
export async function retirerAvoirAction(avoir: string): Promise<Resultat> {
  if (!id.safeParse(avoir).success) return { erreur: messageErreur('P0002') };
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.rpc('retirer_avoir', { p_id: avoir });
  if (error) return { erreur: error.code === '22023' ? 'Le second avis est déjà donné : l’avoir est validé.' : messageErreur(error.code) };
  redirect(`/factures/${data as string}`);
}

/** Second avis : l'avoir prend son numéro, la facture est annulée, le PDF est rangé. */
export async function validerAvoirAction(avoir: string): Promise<Resultat> {
  if (!id.safeParse(avoir).success) return { erreur: messageErreur('P0002') };
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.rpc('valider_avoir', { p_id: avoir });
  if (error) {
    console.error('Avis sur un avoir', error);
    return { erreur: messageErreur(error.code) };
  }
  try {
    const valide = await lireAvoir(avoir);
    if (valide) await pdfDeLAvoir(valide);
  } catch (erreur) {
    console.error('Rangement du PDF après validation', erreur);
  }
  pousserApres();
  refresh();
  return { numero: (data as string | null) ?? null };
}

const schemaEnvoi = z.object({
  a: z.email('Cette adresse ne semble pas valide.'),
  message: z.string().trim().min(1, 'Écris quelques mots au client.').max(4000),
  copieMoi: z.boolean(),
});

/** Envoie l'avoir validé depuis l'adresse de l'asso, PDF archivé joint, copie cachée dans sa boîte. */
export async function envoyerAvoirAction(avoir: string, donnees: z.input<typeof schemaEnvoi>): Promise<Resultat> {
  if (!id.safeParse(avoir).success) return { erreur: messageErreur('P0002') };
  const lu = schemaEnvoi.safeParse({ ...donnees, a: donnees.a.trim().toLowerCase() });
  if (!lu.success) return { erreur: lu.error.issues[0]?.message ?? 'Vérifie le mail.' };
  const moi = await membreCourant();
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi.' };
  const supabase = await supabaseServeur();
  const droit = await supabase.rpc('exiger_envoi_avoir', { p_id: avoir });
  if (droit.error) return { erreur: messageErreur(droit.error.code) };
  const valide = await lireAvoir(avoir);
  if (!valide?.numero) return { erreur: messageErreur('BT006') };
  let piece: Awaited<ReturnType<typeof pdfDeLAvoir>> = null;
  try {
    piece = await pdfDeLAvoir(valide);
  } catch (erreur) {
    console.error('PDF pour l’envoi', erreur);
  }
  if (!piece) return { erreur: 'Le PDF n’a pas pu être préparé. Rien n’est parti : réessaie dans un instant.' };
  try {
    await envoyerMail({
      a: lu.data.a, sujet: `Avoir ${valide.numero} · SimTech-VO`, texte: lu.data.message, html: gabaritClient(lu.data.message),
      nomExpediteur: 'SimTech-VO', copiesCachees: [adresseAsso(), lu.data.copieMoi ? moi.email : undefined].filter((x): x is string => !!x),
      pieces: [{ nom: piece.nom, contenu: piece.pdf, type: 'application/pdf' }],
    });
  } catch (erreur) {
    console.error('Envoi d’un avoir', erreur);
    return { erreur: 'Le mail n’est pas parti. Rien n’a changé : réessaie dans un instant.' };
  }
  const { error } = await supabase.rpc('marquer_avoir_envoye', { p_id: avoir, p_par: 'mail', p_a: lu.data.a });
  if (error) {
    console.error('Avoir marqué envoyé', error);
    return { erreur: 'Le mail est parti, mais l’avoir n’est pas marqué envoyé. Touche « Je l’ai envoyé autrement ».' };
  }
  refresh();
  return {};
}

/** Déposé sur Chorus Pro, ou envoyé par un autre chemin. */
export async function marquerAvoirEnvoyeAction(avoir: string, par: 'chorus' | 'autre'): Promise<Resultat> {
  if (!id.safeParse(avoir).success || !['chorus', 'autre'].includes(par)) return { erreur: messageErreur('P0002') };
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('marquer_avoir_envoye', { p_id: avoir, p_par: par, p_a: null });
  if (error) {
    console.error('Avoir marqué envoyé', error);
    return { erreur: messageErreur(error.code) };
  }
  refresh();
  return {};
}
