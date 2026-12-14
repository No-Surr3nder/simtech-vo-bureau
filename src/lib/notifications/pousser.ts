import 'server-only';
import { sendNotification } from 'web-push';
import { after } from 'next/server';
import { urlAppli } from '@/lib/env';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { clesEnvoi } from './cles';
import { envoyerLaFile, type BilanEnvoi, type LigneFile } from './envoi';
import { estServicePush } from './format';

/**
 * Envoie sur les téléphones ce qui attend dans la file. Plomberie : le serveur lit la file et
 * les abonnements avec sa clé secrète (les personnes connectées n'y ont pas accès). Ne lève
 * jamais : une notification non envoyée reste dans l'appli et repart au prochain passage.
 */
export async function pousserNotifications(): Promise<BilanEnvoi | null> {
  try {
    const admin = supabaseAdmin();
    const cles = await clesEnvoi(admin);
    const vapidDetails = { subject: urlAppli(), publicKey: cles.publique, privateKey: cles.privee };
    return await envoyerLaFile({
      lireFile: async () => {
        const { data, error } = await admin.rpc('notifications_a_pousser');
        if (error) throw new Error(error.message);
        return (data ?? []) as LigneFile[];
      },
      // Six heures de vie : au-delà, une notification ne sert plus à rien sur l'écran verrouillé.
      envoyer: async (abonnement, contenu) => {
        // Jamais ailleurs qu'un service de notification : l'adresse est retirée comme un appareil parti.
        if (!estServicePush(abonnement.endpoint)) throw Object.assign(new Error('Adresse refusée'), { statusCode: 410 });
        await sendNotification(abonnement, contenu, { vapidDetails, TTL: 21_600, timeout: 8_000 });
      },
      marquer: async (ids) => { await admin.rpc('marquer_poussees', { p_ids: ids }); },
      supprimer: async (endpoint) => { await admin.rpc('supprimer_abonnement_mort', { p_endpoint: endpoint }); },
    });
  } catch (erreur) {
    console.error('Envoi des notifications', erreur instanceof Error ? erreur.message : erreur);
    return null;
  }
}

/** Après un geste qui peut prévenir quelqu'un : envoyer, sans faire attendre l'écran. */
export function pousserApres(): void {
  after(() => pousserNotifications());
}
