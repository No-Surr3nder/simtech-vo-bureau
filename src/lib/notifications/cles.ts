import 'server-only';
import { generateVAPIDKeys } from 'web-push';
import type { SupabaseClient } from '@supabase/supabase-js';

export interface ClesEnvoi { publique: string; privee: string }

let enMemoire: ClesEnvoi | null = null;

/**
 * La paire de clés qui signe les notifications (norme VAPID). Fabriquée par le serveur la
 * première fois, rangée dans secrets_serveur, que seul le serveur peut lire : personne ne la
 * voit ni ne la recopie. La clé publique est donnée aux téléphones pour s'abonner.
 */
export async function clesEnvoi(admin: SupabaseClient): Promise<ClesEnvoi> {
  if (enMemoire) return enMemoire;
  const lire = async () => {
    const { data, error } = await admin.from('secrets_serveur').select('valeur').eq('cle', 'vapid').maybeSingle();
    if (error) throw new Error(`Clés d’envoi : ${error.message}`);
    return data ? (JSON.parse(data.valeur as string) as ClesEnvoi) : null;
  };
  let cles = await lire();
  if (!cles) {
    const nouvelles = generateVAPIDKeys();
    // Si deux serveurs fabriquent en même temps, le premier gagne et tous relisent la même.
    const { error } = await admin.from('secrets_serveur').upsert(
      { cle: 'vapid', valeur: JSON.stringify({ publique: nouvelles.publicKey, privee: nouvelles.privateKey }) },
      { onConflict: 'cle', ignoreDuplicates: true },
    );
    if (error) throw new Error(`Clés d’envoi : ${error.message}`);
    cles = await lire();
    if (!cles) throw new Error('Clés d’envoi introuvables après création');
  }
  enMemoire = cles;
  return cles;
}
