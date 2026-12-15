'use server';

import { refresh } from 'next/cache';
import { exigerBureau } from '@/lib/membres/courant';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { preparerEnvoi } from './format';
import { EnvoiRefuse, OpsflowNonBranche, sourceOpsflow } from './source';

export interface ResultatEnvoi { erreur?: string; message?: string }

const REFUS: Record<number, string> = {
  401: 'Ta connexion a expiré. Recharge la page, puis réessaie.',
  403: 'Le site n’a pas reconnu un membre du bureau.',
  503: 'Les notifications OpsFlow ne sont pas branchées sur le site.',
  429: 'Trop d’envois d’un coup. Réessaie dans quelques minutes.',
};

/** Prévenir les téléphones abonnés dans OpsFlow. Tout membre du bureau ; jamais un formateur. */
export async function envoyerOpsflowAction(d: { category: string; title: string; body: string; ouvre: string; lien: string }): Promise<ResultatEnvoi> {
  await exigerBureau();
  const n = preparerEnvoi(d);
  if ('erreur' in n) return { erreur: n.erreur };
  const { data } = await (await supabaseServeur()).auth.getSession();
  if (!data.session) return { erreur: REFUS[401] };
  try {
    const e = await sourceOpsflow().envoyer(n, data.session.access_token);
    refresh();
    if (e.cibles === 0) return { message: 'Personne n’est abonné à ce sujet : rien n’est parti, mais la nouvelle est dans l’historique d’OpsFlow.' };
    return { message: e.envoyes === e.cibles ? `Envoyée à ${e.envoyes} téléphone${e.envoyes > 1 ? 's' : ''}.` : `Envoyée à ${e.envoyes} téléphone${e.envoyes > 1 ? 's' : ''} sur ${e.cibles}.` };
  } catch (e) {
    console.error('OpsFlow : envoi', e instanceof Error ? e.message : e);
    if (e instanceof OpsflowNonBranche) return { erreur: 'Sur un aperçu, rien ne part : l’envoi ne marche que sur bureau.simtech-vo.fr.' };
    if (e instanceof EnvoiRefuse) return { erreur: REFUS[e.statut] ?? 'Le site n’a pas pu envoyer. Réessaie dans un instant.' };
    return { erreur: 'Le site ne répond pas. Réessaie dans un instant.' };
  }
}
