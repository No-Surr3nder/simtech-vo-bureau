'use server';

import { refresh } from 'next/cache';
import { exigerBureau } from '@/lib/membres/courant';
import { preparerEnvoi } from './format';
import { OpsflowNonBranche, sourceOpsflow } from './source';

export interface ResultatEnvoi { erreur?: string; message?: string }

/** Prévenir les téléphones abonnés dans OpsFlow. Tout membre du bureau ; jamais un formateur. */
export async function envoyerOpsflowAction(d: { category: string; title: string; body: string; ouvre: string; lien: string }): Promise<ResultatEnvoi> {
  const moi = await exigerBureau();
  const n = preparerEnvoi(d);
  if ('erreur' in n) return { erreur: n.erreur };
  try {
    const e = await sourceOpsflow().envoyer(n, moi.prenom);
    refresh();
    if (e.cibles === 0) return { message: 'Personne n’est abonné à ce sujet : rien n’est parti, mais la nouvelle est dans l’historique d’OpsFlow.' };
    return { message: e.envoyes === e.cibles ? `Envoyée à ${e.envoyes} téléphone${e.envoyes > 1 ? 's' : ''}.` : `Envoyée à ${e.envoyes} téléphone${e.envoyes > 1 ? 's' : ''} sur ${e.cibles}.` };
  } catch (e) {
    console.error('OpsFlow : envoi', e instanceof Error ? e.message : e);
    return { erreur: e instanceof OpsflowNonBranche ? 'Les notifications OpsFlow ne sont pas branchées : il manque leurs clés dans Vercel.' : 'L’envoi n’a pas marché. Réessaie dans un instant.' };
  }
}
