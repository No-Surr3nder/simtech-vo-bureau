'use server';

import { refresh } from 'next/cache';
import { z } from 'zod';
import { exigerBureau } from '@/lib/membres/courant';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { finProlongee, preparerInvitation } from './format';
import { BetaNonBranchee, sourceBeta } from './source';
import { PROLONGATION_JOURS, type Invitation } from './types';

export interface ResultatInvitation { erreur?: string; invitation?: Invitation }

const message = (e: unknown) => (e instanceof BetaNonBranchee ? 'Testeurs SimFlow n’est pas branché : il manque la clé de SimFlow dans Vercel.' : 'SimFlow ne répond pas. Réessaie dans un instant.');
const id = z.uuid();
const adresse = z.email().max(200);

/** Accoler un SDIS (un client) à une adresse de testeur, ou l'en détacher (null). La base vérifie le droit. */
async function accoler(email: string, client: string | null): Promise<string | null> {
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('accoler_sdis', { p_email: email, p_client: client });
  if (!error) return null;
  return error.code === 'P0002' ? 'Ce client n’existe plus.' : error.code === '42501' ? 'Réservé au bureau.' : 'Le SDIS n’a pas pu être enregistré. Réessaie.';
}

/** Inviter un testeur : un lien personnel, valable pour son adresse. */
export async function inviterTesteurAction(_: ResultatInvitation, form: FormData): Promise<ResultatInvitation> {
  const moi = await exigerBureau();
  const d = preparerInvitation({ label: String(form.get('label') ?? ''), email: String(form.get('email') ?? ''), duree: String(form.get('duree') ?? '15') });
  if (!d) return { erreur: 'Il faut un nom (120 signes au plus) et une adresse e-mail valide.' };
  const client = String(form.get('client') ?? '');
  if (client && !id.safeParse(client).success) return { erreur: 'Ce client n’existe plus.' };
  try {
    const invitation = await sourceBeta().inviter(d, `${moi.prenom} (Bureau)`);
    const erreurSdis = client ? await accoler(d.email, client) : null;
    refresh();
    return erreurSdis ? { invitation, erreur: `Le lien est prêt, mais ${erreurSdis.charAt(0).toLowerCase()}${erreurSdis.slice(1)}` } : { invitation };
  } catch (e) {
    console.error('Bêta : invitation', e instanceof Error ? e.message : e);
    return { erreur: message(e) };
  }
}

export async function supprimerInvitationAction(invitation: string): Promise<{ erreur?: string }> {
  await exigerBureau();
  if (!id.safeParse(invitation).success) return { erreur: 'Invitation introuvable.' };
  try {
    await sourceBeta().supprimerInvitation(invitation);
    refresh();
    return {};
  } catch (e) {
    return { erreur: message(e) };
  }
}

/** « Prolonger 15 jours » (à partir d'aujourd'hui si la bêta est finie) ou « Arrêter » (fin maintenant). Le compte reste. */
export async function changerBetaAction(testeur: string, geste: 'prolonger' | 'arreter'): Promise<{ erreur?: string }> {
  await exigerBureau();
  if (!id.safeParse(testeur).success) return { erreur: 'Testeur introuvable.' };
  try {
    const source = sourceBeta();
    const t = (await source.testeurs()).find((x) => x.id === testeur);
    if (!t) return { erreur: 'Testeur introuvable.' };
    await source.changerFin(testeur, geste === 'prolonger' ? finProlongee(t.beta_until, PROLONGATION_JOURS) : new Date());
    refresh();
    return {};
  } catch (e) {
    return { erreur: message(e) };
  }
}

/** Changer le SDIS d'un testeur ou d'une invitation (« Sans SDIS » : client vide). */
export async function accolerSdisAction(email: string, client: string): Promise<{ erreur?: string }> {
  await exigerBureau();
  const e = adresse.safeParse(email.trim().toLowerCase());
  if (!e.success) return { erreur: 'Adresse invalide.' };
  if (client && !id.safeParse(client).success) return { erreur: 'Ce client n’existe plus.' };
  const erreur = await accoler(e.data, client || null);
  if (erreur) return { erreur };
  refresh();
  return {};
}
