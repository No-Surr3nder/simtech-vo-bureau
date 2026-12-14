'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { adresseAsso, envoyerMail, gabaritClient } from '@/lib/mail';
import { membreCourant } from '@/lib/membres/courant';
import { pousserApres } from '@/lib/notifications/pousser';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { lireDevis } from './lecture';
import { pdfDuDevis } from './pdf';
import { UNITES } from './types';

export interface Resultat { erreur?: string; total?: number | null }

const MESSAGES: Record<string, string> = {
  '42501': 'Seul le responsable du dossier (ou un administrateur) prépare le devis.',
  BT002: 'Ce devis est validé : il ne se modifie plus.',
  P0002: 'Ce devis n’existe plus.',
  '22023': 'Un devis se fait sur une affaire ouverte, avec trente lignes au plus.',
  '23514': 'Une valeur ne passe pas : 1 à 99 stagiaires, 1 à 30 jours, une validité de 15 à 365 jours.',
  BT004: 'Le deuxième avis vient d’un autre membre du bureau.',
  BT006: 'Seul un devis validé s’envoie ou reçoit une réponse.',
};
const messageErreur = (code?: string) => (code && MESSAGES[code]) || 'Ça n’a pas marché. Réessaie dans un instant.';
const id = z.uuid();

const schemaLigne = z.object({
  code: z.string().regex(/^[A-Z0-9-]{2,30}$/).nullable(),
  libelle: z.string().trim().max(200, 'Un intitulé fait 200 caractères au plus.'),
  detail: z.string().trim().max(300, 'Une précision fait 300 caractères au plus.'),
  unite: z.enum(UNITES),
  stagiaires: z.number().int().min(1, 'Au moins 1 stagiaire.').max(99, '99 stagiaires au plus.').nullable(),
  jours: z.number().int().min(1, 'Au moins 1 jour.').max(30, '30 jours au plus.').nullable(),
  quantite: z.number().positive('Une quantité est positive.').max(9999),
  prixSaisi: z.boolean(),
  prix: z.number().min(0).max(999_999).nullable(),
}).refine((l) => l.code !== null || l.libelle.length > 0, 'Donne un intitulé à chaque ligne libre.');

const schemaDevis = z.object({
  objet: z.string().trim().min(1, 'Dis en quelques mots l’objet du devis.').max(300, 'L’objet fait 300 caractères au plus.'),
  validiteJours: z.number().int().min(15, 'Un devis vaut au moins 15 jours.').max(365, 'Un devis vaut un an au plus.'),
  annexeDecharge: z.boolean(),
  mentions: z.string().trim().max(1000, 'Les précisions font 1 000 caractères au plus.'),
  lignes: z.array(schemaLigne).max(30, 'Trente lignes au plus.'),
});
export type DonneesDevis = z.input<typeof schemaDevis>;

/** « Préparer le devis » : un brouillon neuf, puis on l'ouvre. Le dossier passe à l'étape Devis. */
export async function creerDevisAction(dossier: string): Promise<Resultat> {
  if (!id.safeParse(dossier).success) return { erreur: 'Ce dossier n’existe plus.' };
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.rpc('creer_devis', { p_dossier: dossier });
  if (error) {
    console.error('Nouveau devis', error);
    return { erreur: error.code === '42501' ? MESSAGES['42501'] : error.code === '22023' ? 'Un devis se fait sur une affaire ouverte.' : messageErreur() };
  }
  redirect(`/devis/${data as string}`);
}

/** Enregistre le brouillon en entier. La base recalcule les prix et le total : c'est elle qui fait foi. */
export async function enregistrerDevisAction(devis: string, donnees: DonneesDevis): Promise<Resultat> {
  if (!id.safeParse(devis).success) return { erreur: messageErreur('P0002') };
  const lu = schemaDevis.safeParse(donnees);
  if (!lu.success) return { erreur: lu.error.issues[0]?.message ?? 'Vérifie les champs.' };
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.rpc('enregistrer_devis', {
    p_id: devis, p_objet: lu.data.objet, p_validite_jours: lu.data.validiteJours, p_annexe_decharge: lu.data.annexeDecharge,
    p_mentions: lu.data.mentions,
    p_lignes: lu.data.lignes.map((l) => ({
      code: l.code, libelle: l.libelle, detail: l.detail, unite: l.unite, stagiaires: l.stagiaires, jours: l.jours,
      quantite: l.quantite, prix_saisi: l.prixSaisi, prix: l.prix,
    })),
  });
  if (error) {
    console.error('Enregistrement d’un devis', error);
    return { erreur: messageErreur(error.code) };
  }
  refresh();
  return { total: data === null ? null : Number(data) };
}

export interface ResultatAvis { erreur?: string; numero?: string | null }

/**
 * Donner son avis. Le premier (le responsable) prévient le bureau ; le second (un autre membre)
 * valide le devis : la base lui donne son numéro, puis le PDF est rangé avec son empreinte.
 */
export async function donnerAvisAction(devis: string): Promise<ResultatAvis> {
  if (!id.safeParse(devis).success) return { erreur: messageErreur('P0002') };
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.rpc('donner_avis_devis', { p_id: devis });
  if (error) {
    console.error('Avis sur un devis', error);
    // La base dit ce qui manque : « Il manque : la mention TVA, … ».
    return { erreur: error.code === 'BT003' ? `${error.message}.` : error.code === '42501' ? 'Le premier avis est celui du responsable du dossier.' : messageErreur(error.code) };
  }
  const numero = (data as string | null) ?? null;
  if (numero) {
    // Ranger le PDF tout de suite ; s'il échoue, il sera rangé à la première ouverture.
    try {
      const valide = await lireDevis(devis);
      if (valide) await pdfDuDevis(valide);
    } catch (erreur) {
      console.error('Rangement du PDF après validation', erreur);
    }
  }
  pousserApres();
  refresh();
  return { numero };
}

/** « Annuler » après son premier avis, tant que le second n'est pas donné. */
export async function retirerAvisAction(devis: string): Promise<Resultat> {
  if (!id.safeParse(devis).success) return { erreur: messageErreur('P0002') };
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('retirer_avis_devis', { p_id: devis });
  if (error) {
    console.error('Retrait d’un avis', error);
    return { erreur: error.code === '22023' ? 'Le second avis est déjà donné : le devis est validé.' : messageErreur(error.code) };
  }
  refresh();
  return {};
}

const schemaEnvoi = z.object({
  a: z.email('Cette adresse ne semble pas valide.'),
  message: z.string().trim().min(1, 'Écris quelques mots au client.').max(4000, 'Le message fait 4 000 caractères au plus.'),
  copieMoi: z.boolean(),
});
export type DonneesEnvoi = z.input<typeof schemaEnvoi>;

/**
 * Envoie le devis validé depuis l'adresse de l'asso, avec le PDF archivé en pièce jointe. Une copie
 * cachée reste dans la boîte de l'asso (et chez soi si on le demande). Le devis passe « envoyé ».
 */
export async function envoyerDevisAction(devis: string, donnees: DonneesEnvoi): Promise<Resultat> {
  if (!id.safeParse(devis).success) return { erreur: messageErreur('P0002') };
  const lu = schemaEnvoi.safeParse({ ...donnees, a: donnees.a.trim().toLowerCase() });
  if (!lu.success) return { erreur: lu.error.issues[0]?.message ?? 'Vérifie le mail.' };
  const moi = await membreCourant();
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi.' };
  const supabase = await supabaseServeur();
  const droit = await supabase.rpc('exiger_envoi_devis', { p_id: devis });
  if (droit.error) return { erreur: droit.error.code === '42501' ? 'C’est le responsable du dossier (ou un administrateur) qui envoie le devis.' : messageErreur(droit.error.code) };

  const valide = await lireDevis(devis);
  if (!valide?.numero) return { erreur: messageErreur('BT006') };
  let piece: Awaited<ReturnType<typeof pdfDuDevis>>;
  try {
    piece = await pdfDuDevis(valide);
  } catch (erreur) {
    console.error('PDF pour l’envoi', erreur);
    piece = null;
  }
  if (!piece) return { erreur: 'Le PDF n’a pas pu être préparé. Rien n’est parti : réessaie dans un instant.' };

  const asso = adresseAsso();
  try {
    await envoyerMail({
      a: lu.data.a, sujet: `Devis ${valide.numero} · SimTech-VO`, texte: lu.data.message, html: gabaritClient(lu.data.message),
      nomExpediteur: 'SimTech-VO', copiesCachees: [asso, lu.data.copieMoi ? moi.email : undefined].filter((x): x is string => !!x),
      pieces: [{ nom: piece.nom, contenu: piece.pdf, type: 'application/pdf' }],
    });
  } catch (erreur) {
    console.error('Envoi d’un devis', erreur);
    return { erreur: 'Le mail n’est pas parti. Rien n’a changé : réessaie dans un instant.' };
  }
  const { error } = await supabase.rpc('marquer_devis_envoye', { p_id: devis, p_a: lu.data.a });
  if (error) {
    console.error('Devis marqué envoyé', error);
    return { erreur: 'Le mail est parti, mais le devis n’est pas marqué envoyé. Touche « Je l’ai envoyé autrement ».' };
  }
  refresh();
  return {};
}

/** Envoyé par un autre chemin (Chorus Pro, papier, autre boîte). */
export async function marquerEnvoyeAction(devis: string): Promise<Resultat> {
  if (!id.safeParse(devis).success) return { erreur: messageErreur('P0002') };
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('marquer_devis_envoye', { p_id: devis, p_a: null });
  if (error) {
    console.error('Devis marqué envoyé', error);
    return { erreur: error.code === '42501' ? 'C’est le responsable du dossier (ou un administrateur) qui envoie le devis.' : messageErreur(error.code) };
  }
  refresh();
  return {};
}

/** La réponse du client. Accepté : le dossier passe à la formation, et le bureau est prévenu. */
export async function deciderDevisAction(devis: string, issue: 'accepte' | 'refuse' | 'annule'): Promise<Resultat> {
  if (!id.safeParse(devis).success || !['accepte', 'refuse', 'annule'].includes(issue)) return { erreur: messageErreur('P0002') };
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('decider_devis', { p_id: devis, p_issue: issue });
  if (error) {
    console.error('Réponse à un devis', error);
    return { erreur: error.code === '42501' ? 'C’est le responsable du dossier (ou un administrateur) qui note la réponse.' : messageErreur(error.code) };
  }
  if (issue === 'accepte') pousserApres();
  refresh();
  return {};
}
