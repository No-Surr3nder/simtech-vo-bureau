'use server';

import { randomUUID } from 'node:crypto';
import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { adresseAsso } from '@/lib/mail';
import { membreCourant } from '@/lib/membres/courant';
import { estDuBureau } from '@/lib/roles';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { pdfDuDevis } from '@/lib/devis/pdf';
import { lireDevis } from '@/lib/devis/lecture';
import { pdfDeLaFacture } from '@/lib/factures/pdf';
import { lireFacture } from '@/lib/factures/lecture';
import { envoyerReponse } from './envoi';
import { conversations } from './format';
import { lireConversation } from './lecture';
import { avecPieces, destinataire, enTetesFil, htmlEnvoye, identifiantMessage, mailARepondre, objetReponse, texteEnvoye } from './reponse';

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
interface PieceJointe { sorte: 'devis' | 'facture'; id: string; libelle: string; premierEnvoi: boolean; nom: string; contenu: Buffer }

/**
 * Les pièces à joindre, lues avec les droits de la personne : du même dossier que la conversation,
 * numérotées, et leur PDF archivé (empreinte vérifiée). Une pièce pas encore envoyée demande le droit
 * de l'envoyer (un membre qui suit le dossier) : la joindre, c'est l'envoyer.
 */
async function lirePiecesJointes(cles: string[], dossier: string | null): Promise<PieceJointe[] | { erreur: string }> {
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

export async function repondreMailAction(mail: string, texte: string, cles: string[] = []): Promise<Resultat & { avertissement?: string; message?: string }> {
  const moi = await membreCourant();
  if (!moi || !estDuBureau(moi.role)) return { erreur: messageErreur('42501') };
  if (!id.safeParse(mail).success) return { erreur: messageErreur('P0002') };
  const lu = texteReponse.safeParse(texte);
  if (!lu.success) return { erreur: lu.error.issues[0]?.message };
  const conversation = await lireConversation(mail);
  if (!conversation) return { erreur: messageErreur('P0002') };
  // Ma boîte : la réponse part de mon adresse, avec le compte de ma boîte (pris au coffre par le serveur seul).
  const perso = conversation.mail.boite;
  if (perso && perso.id !== moi.id) return { erreur: 'Ce mail est dans la boîte d’un autre membre : lui seul y répond.' };
  let compte: { utilisateur: string; motDePasse: string } | undefined;
  if (perso) {
    const { data } = await supabaseAdmin().rpc('acces_boite', { p_membre: moi.id });
    const acces = (data as { adresse: string; mot_de_passe: string }[] | null)?.[0];
    if (!acces) return { erreur: 'Ta boîte n’est plus branchée : rebranche-la dans Réglages.' };
    compte = { utilisateur: acces.adresse, motDePasse: acces.mot_de_passe };
  }
  const adresse = compte?.utilisateur ?? adresseAsso();
  if (!adresse) return { erreur: 'La boîte de l’asso n’est pas réglée : la réponse ne peut pas partir.' };
  const [c] = conversations(conversation.fil);
  if (c?.etat === 'en_cours' && c.prisPar && c.prisPar.id !== moi.id) return { erreur: `${c.prisPar.prenom} s’en occupe : laisse-lui la réponse.` };
  const cible = mailARepondre(conversation.fil);
  const a = cible ? destinataire(cible) : null;
  if (!cible || !a) return { erreur: 'Je ne trouve pas à qui répondre.' };

  let pieces: PieceJointe[];
  try {
    const lues = await lirePiecesJointes(Array.isArray(cles) ? cles.map(String) : [], c?.dossier?.id ?? null);
    if (!Array.isArray(lues)) return lues;
    pieces = lues;
  } catch (erreur) {
    console.error('Pièces d’une réponse', erreur);
    return { erreur: 'Les pièces jointes n’ont pas pu être préparées. Rien n’est parti : réessaie dans un instant.' };
  }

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
      pieces: pieces.map((p) => ({ nom: p.nom, contenu: p.contenu, type: 'application/pdf' })), compte,
    }));
  } catch (erreur) {
    console.error('Réponse non envoyée', erreur);
    refresh();
    return { erreur: 'La réponse n’est pas partie (serveur de mail). Ton texte est gardé : réessaie dans un instant.' };
  }
  // Une pièce jointe pour la première fois est envoyée : on le note, comme un envoi par le devis.
  const nonNotees: string[] = [];
  for (const p of pieces.filter((x) => x.premierEnvoi)) {
    const { error } = p.sorte === 'devis'
      ? await supabase.rpc('marquer_devis_envoye', { p_id: p.id, p_a: a })
      : await supabase.rpc('marquer_facture_envoyee', { p_id: p.id, p_par: 'mail', p_a: a });
    if (error) {
      console.error('Pièce jointe, envoi pas noté', error);
      nonNotees.push(p.libelle);
    }
  }
  const { error } = await supabase.rpc('noter_reponse', {
    p_id: cible.id, p_message_id: messageId, p_de: adresse, p_a: [a], p_objet: objet, p_texte: lu.data,
    p_pieces: pieces.map((p) => ({ nom: p.nom, type: 'application/pdf', taille: p.contenu.length })),
  });
  refresh();
  const avec = avecPieces(pieces.map((p) => p.libelle));
  const envoyees = pieces.filter((p) => p.premierEnvoi && !nonNotees.includes(p.libelle)).map((p) => p.libelle);
  const message = `Réponse envoyée${avec ? ` ${avec}` : ''}. La conversation est réglée.${envoyees.length ? ` ${envoyees.join(', ')} : noté${envoyees.length > 1 ? 's' : ''} envoyé${envoyees.length > 1 ? 's' : ''}.` : ''}`;
  if (nonNotees.length) return { message, avertissement: `Réponse partie ${avec}, mais ${nonNotees.join(', ')} n’est pas noté envoyé : fais-le depuis la pièce.` };
  if (error) {
    // Elle est partie : le relevé des envoyés l'ajoutera à la conversation dans les 5 minutes.
    console.error('Réponse partie, pas notée', error);
    return { message, avertissement: 'Réponse partie. Elle apparaîtra ici dans quelques minutes.' };
  }
  return rangee ? { message } : { message, avertissement: 'Réponse partie, mais pas rangée dans les envoyés de la boîte.' };
}
