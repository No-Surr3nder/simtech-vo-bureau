import 'server-only';
import { nomSdis } from './format';
import { URL_SUPABASE_SIMFLOW, type Invitation, type LigneUsage, type Retour, type Testeur } from './types';

/** La clé de SimFlow manque : la page le dit, au lieu de planter. */
export class BetaNonBranchee extends Error {}

/**
 * La base de SimFlow (autre projet Supabase), par son API, avec la clé secrète de SimFlow rangée dans
 * Vercel (SIMFLOW_SUPABASE_SECRET). Seulement côté serveur, et seulement après exigerBureau().
 */
export function sourceBeta(env: Record<string, string | undefined> = process.env, chercher: typeof fetch = fetch) {
  const cle = env.SIMFLOW_SUPABASE_SECRET?.trim();
  if (!cle) throw new BetaNonBranchee('SIMFLOW_SUPABASE_SECRET manquant');
  const url = env.SIMFLOW_SUPABASE_URL?.trim() || URL_SUPABASE_SIMFLOW;
  const appel = async (chemin: string, init: RequestInit = {}) => {
    const r = await chercher(`${url}/rest/v1/${chemin}`, {
      ...init,
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
      headers: { apikey: cle, authorization: `Bearer ${cle}`, 'content-type': 'application/json', ...(init.headers ?? {}) },
    });
    if (r.status === 401 || r.status === 403) throw new BetaNonBranchee(`SimFlow refuse la clé (${r.status})`);
    if (!r.ok) throw new Error(`SimFlow ${r.status} sur ${chemin.split('?')[0]}`);
    return r.status === 204 ? null : r.json();
  };
  type Profil = { id: string; full_name: string | null; email: string | null; sdis_id: string | null; cis: string | null; beta_until: string };
  return {
    // Une invitation créée depuis SimFlow peut n'avoir ni nom ni adresse.
    invitations: async (): Promise<Invitation[]> =>
      ((await appel('beta_invitations?select=*&order=created_at.desc')) as Invitation[]).map((i) => ({ ...i, label: i.label ?? 'Sans nom', email: i.email ?? '' })),
    async inviter(d: { label: string; email: string; duration_days: number }, par: string): Promise<Invitation> {
      const [i] = (await appel('beta_invitations?select=*', { method: 'POST', headers: { prefer: 'return=representation' }, body: JSON.stringify({ ...d, created_by_label: par }) })) as Invitation[];
      return i;
    },
    async supprimerInvitation(id: string): Promise<void> {
      await appel(`beta_invitations?id=eq.${encodeURIComponent(id)}&used_at=is.null`, { method: 'DELETE' });
    },
    async testeurs(): Promise<Testeur[]> {
      const p = (await appel('profiles?select=id,full_name,email,sdis_id,cis,beta_until&beta_until=not.is.null&order=beta_until.desc')) as Profil[];
      return p.map((x) => ({ id: x.id, nom: (x.full_name ?? '').trim(), email: x.email ?? '', sdis: nomSdis(x.sdis_id), cis: x.cis ?? '', beta_until: x.beta_until }));
    },
    async changerFin(id: string, fin: Date): Promise<void> {
      await appel(`profiles?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ beta_until: fin.toISOString() }) });
    },
    retours: async (): Promise<Retour[]> => (await appel('beta_feedback?select=*&order=created_at.desc')) as Retour[],
    /** L'usage des testeurs depuis un jour donné (AAAA-MM-JJ, heure de Paris). */
    usage: async (depuis: string): Promise<LigneUsage[]> => (await appel(`beta_usage?select=user_id,day,screen,minutes,visits&day=gte.${depuis}&limit=10000`)) as LigneUsage[],
  };
}
