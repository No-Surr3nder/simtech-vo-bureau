'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { supabaseServeur } from '@/lib/supabase/serveur';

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
