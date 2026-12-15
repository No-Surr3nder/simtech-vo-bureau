import 'server-only';
import { randomUUID } from 'node:crypto';
import { sendNotification } from 'web-push';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { charge, compter, racines } from './format';
import type { AbonneOpsflow, Comptes, EnvoiOpsflow, NotificationOpsflow } from './types';

export class OpsflowNonBranche extends Error { constructor() { super('Clés OpsFlow absentes'); } }

/** La table partagée avec le site (`espace_docs`) : une ligne par fiche, rangée sous sa racine. */
export interface Table {
  lister<T>(racine: string, limite: number): Promise<T[]>;
  ajouter(racine: string, id: string, ajouteLe: string, donnees: unknown): Promise<void>;
  supprimer(racine: string, id: string): Promise<void>;
}
export type Pousser = (a: AbonneOpsflow, contenu: string) => Promise<void>;

function tableSupabase(): Table {
  const admin = supabaseAdmin();
  return {
    async lister<T>(racine: string, limite: number) {
      const { data, error } = await admin.from('espace_docs').select('donnees').eq('racine', racine).order('ajoute_le', { ascending: false }).limit(limite);
      if (error) throw new Error(`OpsFlow : lecture de ${racine} : ${error.message}`);
      return (data ?? []).map((l) => l.donnees as T);
    },
    async ajouter(racine, id, ajouteLe, donnees) {
      const { error } = await admin.from('espace_docs').insert({ racine, id, ajoute_le: ajouteLe, donnees });
      if (error) throw new Error(`OpsFlow : écriture : ${error.message}`);
    },
    async supprimer(racine, id) {
      const { error } = await admin.from('espace_docs').delete().eq('racine', racine).eq('id', id);
      if (error) throw new Error(`OpsFlow : suppression : ${error.message}`);
    },
  };
}

function pousserWeb(env: NodeJS.ProcessEnv): Pousser | null {
  const publicKey = env.OPSFLOW_VAPID_PUBLIC, privateKey = env.OPSFLOW_VAPID_PRIVATE;
  if (!publicKey || !privateKey) return null;
  // Urgence « haute » : sinon Android retient le message tant que le téléphone est en veille.
  return async (a, contenu) => { await sendNotification({ endpoint: a.endpoint, keys: a.keys }, contenu, { vapidDetails: { subject: 'mailto:contact@simtech-vo.fr', publicKey, privateKey }, TTL: 86_400, urgency: 'high', timeout: 5_000 }); };
}

/**
 * Lire les abonnés et l'historique, envoyer. Réservé au serveur, toujours après exigerBureau() :
 * la table est fermée aux comptes (RLS sans règle), seule la clé secrète l'ouvre, comme pour le site.
 */
export function sourceOpsflow(env: NodeJS.ProcessEnv = process.env, table: Table = tableSupabase(), pousser: Pousser | null = pousserWeb(env)) {
  const r = racines(env.VERCEL_ENV);
  return {
    branche: pousser !== null,
    async comptes(): Promise<Comptes> { return compter(await table.lister<AbonneOpsflow>(r.abonnes, 5000)); },
    historique: (limite = 30) => table.lister<EnvoiOpsflow>(r.envois, limite),
    /** Envoie aux appareils abonnés au sujet (par paquets de 20), retire ceux qui n'existent plus, range l'envoi. */
    async envoyer(n: NotificationOpsflow, par: string, maintenant = new Date()): Promise<EnvoiOpsflow> {
      if (!pousser) throw new OpsflowNonBranche();
      const cibles = (await table.lister<AbonneOpsflow>(r.abonnes, 5000)).filter((a) => a.categories.includes(n.category));
      const envoi: EnvoiOpsflow = { id: randomUUID(), ajouteLe: maintenant.toISOString(), ...n, par, cibles: cibles.length, envoyes: 0 };
      const contenu = charge(envoi.id, n, envoi.ajouteLe);
      for (let i = 0; i < cibles.length; i += 20) {
        await Promise.all(cibles.slice(i, i + 20).map(async (a) => {
          try {
            await pousser(a, contenu);
            envoi.envoyes++;
          } catch (e) {
            const code = (e as { statusCode?: number }).statusCode;
            if (code === 404 || code === 410) await table.supprimer(r.abonnes, a.id).catch(() => {});
            else console.error('OpsFlow : envoi', code ?? (e instanceof Error ? e.message : e));
          }
        }));
      }
      await table.ajouter(r.envois, envoi.id, envoi.ajouteLe, envoi);
      return envoi;
    },
  };
}
