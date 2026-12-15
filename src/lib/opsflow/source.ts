import 'server-only';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { compter, racines } from './format';
import { ORIGINE_SITE, type AbonneOpsflow, type Comptes, type EnvoiOpsflow, type NotificationOpsflow } from './types';

/** Envoi impossible ici (un aperçu) : rien ne part chez les vrais abonnés. */
export class OpsflowNonBranche extends Error { constructor() { super('Envoi OpsFlow réservé à la production'); } }
/** Le site a refusé l'envoi (connexion, droit, contenu) ou n'a pas répondu. */
export class EnvoiRefuse extends Error { constructor(public statut: number) { super(`Site : ${statut}`); } }

/** La table partagée avec le site (`espace_docs`), en lecture seule ici. */
export interface Table { lister<T>(racine: string, limite: number): Promise<T[]> }
type Chercher = typeof fetch;

function tableSupabase(): Table {
  const admin = supabaseAdmin();
  return {
    async lister<T>(racine: string, limite: number) {
      const { data, error } = await admin.from('espace_docs').select('donnees').eq('racine', racine).order('ajoute_le', { ascending: false }).limit(limite);
      if (error) throw new Error(`OpsFlow : lecture de ${racine} : ${error.message}`);
      return (data ?? []).map((l) => l.donnees as T);
    },
  };
}

/**
 * Les abonnés et l'historique se lisent dans la table partagée ; l'envoi passe par le site, qui garde
 * les clés d'envoi et vérifie lui-même que la personne connectée est du bureau (jeton de connexion transmis).
 * Réservé au serveur, toujours après exigerBureau().
 */
export function sourceOpsflow(envVercel: string | undefined = process.env.VERCEL_ENV, table: Table = tableSupabase(), chercher: Chercher = fetch) {
  const r = racines(envVercel);
  return {
    branche: envVercel === 'production',
    async comptes(): Promise<Comptes> { return compter(await table.lister<AbonneOpsflow>(r.abonnes, 5000)); },
    historique: (limite = 30) => table.lister<EnvoiOpsflow>(r.envois, limite),
    async envoyer(n: NotificationOpsflow, jeton: string): Promise<Pick<EnvoiOpsflow, 'id' | 'cibles' | 'envoyes'>> {
      if (envVercel !== 'production') throw new OpsflowNonBranche();
      const rep = await chercher(`${ORIGINE_SITE}/api/opsflow/envoyer`, {
        method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(25_000),
        headers: { 'content-type': 'application/json', authorization: `Bearer ${jeton}` },
        body: JSON.stringify(n),
      });
      if (!rep.ok) throw new EnvoiRefuse(rep.status);
      return (await rep.json()) as Pick<EnvoiOpsflow, 'id' | 'cibles' | 'envoyes'>;
    },
  };
}
