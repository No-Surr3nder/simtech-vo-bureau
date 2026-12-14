'use server';

import { randomUUID } from 'node:crypto';
import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { adresseAsso } from '@/lib/mail';
import { membreCourant } from '@/lib/membres/courant';
import { estDuBureau } from '@/lib/roles';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { envoyerReponse } from './envoi';
import { conversations } from './format';
import { lireConversation } from './lecture';
import { destinataire, enTetesFil, htmlEnvoye, identifiantMessage, mailARepondre, objetReponse, texteEnvoye } from './reponse';

export interface Resultat { erreur?: string }

const MESSAGES: Record<string, string> = {
  '42501': 'Le courrier est réservé au bureau.',
  BT001: 'Quelqu’un s’en occupe déjà.',
  BT006: 'Un mail envoyé ne se rouvre pas.',
  P0002: 'Ce mail (ou ce dossier) n’existe plus.',
};
const messageErreur = (code?: string, message?: string) =>
  (code === 'BT001' && message) || (code && MESSAGES[code]) || 'Ça n’a pas marché. Réessaie dans un instant.';
const id = z.uuid();

async function geste(fonction: string, mail: string, autres: Record<string, unknown> = {}): Promise<Resultat> {
  if (!id.safeParse(mail).success) return { erreur: messageErreur('P0002') };
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc(fonction, { p_id: mail, ...autres });
  refresh();
  if (error) {
    if (!['BT001', 'BT006', 'P0002', '42501'].includes(error.code)) console.error(`Courrier (${fonction})`, error);
    return { erreur: messageErreur(error.code, error.message) };
  }
  return {};
}

/** « Je m'en occupe » : la conversation est à moi. */
export async function prendreMailAction(mail: string): Promise<Resultat> {
  return geste('prendre_mail', mail);
}

/** « Annuler » : je ne m'en occupe plus. */
export async function lacherMailAction(mail: string): Promise<Resultat> {
  return geste('lacher_mail', mail);
}

/** « C'est réglé » : on a répondu, ou il n'y a rien à faire. */
export async function reglerMailAction(mail: string): Promise<Resultat> {
  return geste('regler_mail', mail);
}

export async function rouvrirMailAction(mail: string): Promise<Resultat> {
  return geste('rouvrir_mail', mail);
}

/** « Rien à faire » : publicité, notification automatique. Le mail reste consultable. */
export async function ignorerMailAction(mail: string): Promise<Resultat> {
  return geste('ignorer_mail', mail);
}

/** Range la conversation dans un dossier (ou l'en retire). */
export async function rangerMailAction(mail: string, _: Resultat, form: FormData): Promise<Resultat> {
  const choix = String(form.get('dossier') ?? '');
  if (choix !== 'aucun' && !id.safeParse(choix).success) return { erreur: 'Choisis un dossier.' };
  return geste('ranger_mail', mail, { p_dossier: choix === 'aucun' ? null : choix });
}

/** Une tâche « Répondre à… » pour moi, rangée dans le dossier du mail ; on l'ouvre. */
export async function mailEnTacheAction(mail: string): Promise<Resultat> {
  if (!id.safeParse(mail).success) return { erreur: messageErreur('P0002') };
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.rpc('mail_en_tache', { p_id: mail });
  if (error) {
    console.error('Courrier (en tâche)', error);
    return { erreur: messageErreur(error.code, error.message) };
  }
  redirect(`/taches/${data as string}`);
}

const texteReponse = z.string().trim().min(1, 'Écris ta réponse.').max(20_000, 'Ta réponse fait 20 000 caractères au plus.');

/**
 * Répondre depuis l'appli : la réponse part de contact@ (avec ton nom), se range dans les envoyés
 * de la boîte, entre dans la conversation, et la conversation est réglée. On répond au dernier
 * mail reçu ; quelqu'un d'autre s'en occupe ? On ne répond pas à sa place.
 */
export async function repondreMailAction(mail: string, texte: string): Promise<Resultat & { avertissement?: string }> {
  const moi = await membreCourant();
  if (!moi || !estDuBureau(moi.role)) return { erreur: messageErreur('42501') };
  if (!id.safeParse(mail).success) return { erreur: messageErreur('P0002') };
  const lu = texteReponse.safeParse(texte);
  if (!lu.success) return { erreur: lu.error.issues[0]?.message };
  const adresse = adresseAsso();
  if (!adresse) return { erreur: 'La boîte de l’asso n’est pas réglée : la réponse ne peut pas partir.' };

  const conversation = await lireConversation(mail);
  if (!conversation) return { erreur: messageErreur('P0002') };
  const [c] = conversations(conversation.fil);
  if (c?.etat === 'en_cours' && c.prisPar && c.prisPar.id !== moi.id) return { erreur: `${c.prisPar.prenom} s’en occupe : laisse-lui la réponse.` };
  const cible = mailARepondre(conversation.fil);
  const a = cible ? destinataire(cible) : null;
  if (!cible || !a) return { erreur: 'Je ne trouve pas à qui répondre.' };

  const supabase = await supabaseServeur();
  // « Je m'en occupe » d'abord : personne d'autre ne répond en même temps.
  if (c && (c.etat === 'a_traiter' || c.etat === 'en_cours')) {
    const { error } = await supabase.rpc('prendre_mail', { p_id: cible.id });
    if (error) return { erreur: messageErreur(error.code, error.message) };
  }

  const messageId = identifiantMessage(adresse, randomUUID());
  const objet = objetReponse(cible.objet);
  let rangee: boolean;
  try {
    ({ rangee } = await envoyerReponse({
      nomExpediteur: `${moi.prenom} ${moi.nom} · SimTech-VO`, adresseAsso: adresse, a, objet,
      texte: texteEnvoye(lu.data, cible), html: htmlEnvoye(lu.data, cible), messageId, ...enTetesFil(cible),
    }));
  } catch (erreur) {
    console.error('Réponse non envoyée', erreur);
    refresh();
    return { erreur: 'La réponse n’est pas partie (serveur de mail). Ton texte est gardé : réessaie dans un instant.' };
  }
  const { error } = await supabase.rpc('noter_reponse', {
    p_id: cible.id, p_message_id: messageId, p_de: adresse, p_a: [a], p_objet: objet, p_texte: lu.data,
  });
  refresh();
  if (error) {
    // Elle est partie : le relevé des envoyés l'ajoutera à la conversation dans les 5 minutes.
    console.error('Réponse partie, pas notée', error);
    return { avertissement: 'Réponse partie. Elle apparaîtra ici dans quelques minutes.' };
  }
  return rangee ? {} : { avertissement: 'Réponse partie, mais pas rangée dans les envoyés de la boîte.' };
}
