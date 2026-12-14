'use server';

import { headers } from 'next/headers';
import { refresh } from 'next/cache';
import { sendNotification } from 'web-push';
import { z } from 'zod';
import { urlAppli } from '@/lib/env';
import { membreCourant } from '@/lib/membres/courant';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { clesEnvoi } from './cles';
import { estServicePush, nomAppareil } from './format';
import { CATEGORIES } from './types';

const id = z.uuid();
const endpoint = z.string().max(1000).refine(estServicePush, 'Service de notification inconnu');
const cle = z.string().regex(/^[A-Za-z0-9_-]+=*$/).min(8).max(200);
const schemaAbonnement = z.object({ endpoint, keys: z.object({ p256dh: cle, auth: cle }) });
const schemaPreferences = z.object({
  telephone: z.object(Object.fromEntries(CATEGORIES.map((c) => [c, z.boolean()])) as Record<(typeof CATEGORIES)[number], z.ZodBoolean>),
  heuresCalmes: z.boolean(),
});

/** Ouvrir une notification la marque lue. */
export async function marquerLueAction(notification: string): Promise<void> {
  if (!id.safeParse(notification).success) return;
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('marquer_notifications_lues', { p_ids: [notification] });
  if (error) console.error('Notification lue', error);
}

export async function toutMarquerLuAction(): Promise<void> {
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('marquer_notifications_lues', { p_ids: null });
  if (error) console.error('Tout marquer lu', error);
  refresh();
}

export async function reglerNotificationsAction(preferences: unknown): Promise<{ erreur?: string }> {
  const lu = schemaPreferences.safeParse(preferences);
  if (!lu.success) return { erreur: 'Réglage incompris. Recharge la page.' };
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('regler_notifications', { p_telephone: lu.data.telephone, p_heures_calmes: lu.data.heuresCalmes });
  if (error) {
    console.error('Réglage des notifications', error);
    return { erreur: 'Le réglage n’a pas été enregistré. Réessaie.' };
  }
  return {};
}

/** Cet appareil reçoit désormais les notifications de la personne connectée. */
export async function enregistrerAppareilAction(abonnement: unknown): Promise<{ erreur?: string }> {
  const lu = schemaAbonnement.safeParse(abonnement);
  if (!lu.success) return { erreur: 'Cet appareil n’a pas donné d’adresse valable. Réessaie.' };
  const agent = (await headers()).get('user-agent') ?? '';
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('enregistrer_abonnement', {
    p_endpoint: lu.data.endpoint, p_p256dh: lu.data.keys.p256dh, p_auth: lu.data.keys.auth, p_appareil: nomAppareil(agent),
  });
  if (error) {
    console.error('Abonnement aux notifications', error);
    return { erreur: 'L’appareil n’a pas pu être enregistré. Réessaie.' };
  }
  refresh();
  return {};
}

export async function retirerAppareilAction(adresse: string): Promise<void> {
  if (!endpoint.safeParse(adresse).success) return;
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('retirer_abonnement', { p_endpoint: adresse });
  if (error) console.error('Retrait d’un appareil', error);
  refresh();
}

/** Envoie un essai à un de MES appareils (la base le vérifie : je ne vois que les miens). */
export async function essaiAction(adresse: string): Promise<{ erreur?: string }> {
  const moi = await membreCourant();
  if (!moi || !endpoint.safeParse(adresse).success) return { erreur: 'Ta session a expiré. Reconnecte-toi.' };
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('abonnements_push').select('endpoint, p256dh, auth').eq('endpoint', adresse).maybeSingle();
  if (!data) return { erreur: 'Cet appareil n’est plus enregistré. Réactive les notifications.' };
  try {
    const cles = await clesEnvoi(supabaseAdmin());
    await sendNotification(
      { endpoint: data.endpoint, keys: { p256dh: data.p256dh, auth: data.auth } },
      JSON.stringify({ titre: 'Ça marche', corps: `${moi.prenom}, les notifications du Bureau arrivent sur cet appareil.`, lien: '/reglages/notifications', etiquette: 'essai', categorie: 'taches' }),
      { vapidDetails: { subject: urlAppli(), publicKey: cles.publique, privateKey: cles.privee }, TTL: 600, timeout: 8_000 },
    );
    return {};
  } catch (erreur) {
    console.error('Essai de notification', (erreur as { statusCode?: number })?.statusCode ?? erreur);
    return { erreur: 'L’essai n’est pas parti. Coupe puis réactive les notifications sur cet appareil.' };
  }
}
