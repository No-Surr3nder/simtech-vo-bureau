import 'server-only';
import { supabaseServeur } from '@/lib/supabase/serveur';
import type { Invitation, Testeur } from './types';

/** Un SDIS (client du Bureau) accolé à l'adresse d'un testeur ou d'une invitation. */
export interface SdisAccole { id: string; nom: string }
export type SdisParAdresse = Record<string, SdisAccole>;

/** Les SDIS accolés, par adresse (en minuscules). Lus dans la base du Bureau (bureau seul, par la RLS). */
export async function lireSdisDesTesteurs(client?: string): Promise<SdisParAdresse> {
  const supabase = await supabaseServeur();
  let requete = supabase.from('testeurs_clients').select('email, client, clients(nom)').limit(1000);
  if (client) requete = requete.eq('client', client);
  const { data, error } = await requete;
  if (error) throw new Error(`Lecture des SDIS des testeurs : ${error.message}`);
  const sdis: SdisParAdresse = {};
  for (const l of (data ?? []) as unknown as { email: string; client: string; clients: { nom: string } | null }[]) {
    sdis[l.email] = { id: l.client, nom: l.clients?.nom ?? 'Client' };
  }
  return sdis;
}

/** La liste courte des clients, pour choisir un SDIS. */
export async function lireChoixSdis(): Promise<SdisAccole[]> {
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.from('clients').select('id, nom').order('nom').limit(500);
  if (error) throw new Error(`Lecture des clients : ${error.message}`);
  return (data ?? []) as SdisAccole[];
}

/** Un testeur vu depuis la fiche de son SDIS. */
export interface TesteurDuClient { email: string; nom: string | null; etat: string | null; actif: boolean }

const DATE = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' });

/** Les testeurs SimFlow accolés à un client, avec leur état lu dans SimFlow quand la clé est là. */
export async function lireTesteursDuClient(client: string, maintenant = new Date()): Promise<TesteurDuClient[]> {
  const adresses = Object.keys(await lireSdisDesTesteurs(client));
  if (adresses.length === 0) return [];
  const { joursRestants, etatInvitation } = await import('./format');
  let testeurs: Testeur[] = [];
  let invitations: Invitation[] = [];
  try {
    const { sourceBeta } = await import('./source');
    const source = sourceBeta();
    [testeurs, invitations] = await Promise.all([source.testeurs(), source.invitations()]);
  } catch {
    return adresses.sort().map((email) => ({ email, nom: null, etat: null, actif: false }));
  }
  return adresses.map((email) => {
    const t = testeurs.find((x) => x.email.toLowerCase() === email);
    if (t) {
      const jours = joursRestants(t.beta_until, maintenant);
      return { email, nom: t.nom || null, actif: jours > 0, etat: jours > 0 ? `encore ${jours} jour${jours > 1 ? 's' : ''}` : `fini le ${DATE.format(new Date(t.beta_until))}` };
    }
    const i = invitations.find((x) => x.email.toLowerCase() === email && etatInvitation(x, maintenant) === 'attente');
    return { email, nom: i?.label ?? null, actif: false, etat: i ? 'invité' : 'pas inscrit' };
  }).sort((a, b) => Number(b.actif) - Number(a.actif) || (a.nom ?? a.email).localeCompare(b.nom ?? b.email, 'fr'));
}
