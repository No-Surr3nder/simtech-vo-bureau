import 'server-only';
import { URL_SUPABASE_SIMFLOW } from '@/lib/beta/types';
import { calculerTemps, estFiche, joursComplets, jourParis, titreDePage } from './calcul';
import { EQUIPE_VERCEL, PROJETS, type Dimension, type Ligne, type LigneUsage, type Periode, type Projet, type Tableau, type TempsSimflow, type Total } from './types';

/** Clé absente : la page le dit, sans planter. */
export class StatsNonBranchees extends Error { constructor(quoi: string) { super(`${quoi} manquant`); } }

type Chercher = typeof fetch;
const nombre = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0);
const total = (d: Record<string, unknown> | null | undefined): Total => ({ visiteurs: nombre(d?.visitors), pages: nombre(d?.pageviews) });
const ZERO: Total = { visiteurs: 0, pages: 0 };

/** Vercel Web Analytics, par son API (lecture seule), avec le jeton rangé dans Vercel. */
export function sourceVercel(jeton: string, chercher: Chercher = fetch) {
  const appel = async (chemin: string, p: Record<string, string>) => {
    const r = await chercher(`https://api.vercel.com/v1/query/web-analytics/${chemin}?${new URLSearchParams({ ...p, teamId: EQUIPE_VERCEL })}`, { headers: { authorization: `Bearer ${jeton}` }, cache: 'no-store' });
    if (r.status === 401 || r.status === 403) throw new StatsNonBranchees(`Jeton Vercel refusé (${r.status})`);
    // Mesure d'audience pas activée sur ce projet : aucune donnée, pas une panne.
    if (r.status === 400 && (await r.clone().text()).includes('web_analytics_not_enabled')) return { data: null };
    if (!r.ok) throw new Error(`Vercel ${r.status} ${chemin}`);
    return (await r.json()) as { data: unknown };
  };
  return {
    async compter(projet: Projet, depuis: Date, jusqua: Date, filtre?: string): Promise<Total> {
      const r = await appel('visits/count', { projectId: PROJETS[projet].id, since: depuis.toISOString(), until: jusqua.toISOString(), ...(filtre ? { filter: filtre } : {}) });
      return total(r.data as Record<string, unknown>);
    },
    async repartir(projet: Projet, par: Dimension, depuis: Date, jusqua: Date, limite = 10): Promise<Ligne[]> {
      const r = await appel('visits/aggregate', { projectId: PROJETS[projet].id, by: par, since: depuis.toISOString(), until: jusqua.toISOString(), limit: String(limite) });
      return (Array.isArray(r.data) ? r.data : []).map((l: Record<string, unknown>) => ({ cle: String((par === 'day' ? l.day ?? l.timestamp : l[par]) ?? ''), ...total(l) }));
    },
  };
}
export type SourceVercel = ReturnType<typeof sourceVercel>;

const memoire = new Map<string, { le: number; t: Tableau }>();

/** Tout ce que montre la page, pour un projet et une période (gardé 5 minutes par instance du serveur). */
export async function tableau(projet: Projet, periode: Periode, maintenant = new Date(), s: SourceVercel | null = null): Promise<Tableau> {
  const cle = `${projet}:${periode}`;
  const m = memoire.get(cle);
  if (!s && m && maintenant.getTime() - m.le < 5 * 60_000) return m.t;
  const jeton = process.env.VERCEL_STATS_TOKEN;
  if (!s && !jeton) throw new StatsNonBranchees('VERCEL_STATS_TOKEN');
  const src = s ?? sourceVercel(jeton!);
  // Jours entiers, aujourd'hui compris (Vercel arrondit les bornes au jour).
  const demain = new Date(Date.UTC(maintenant.getUTCFullYear(), maintenant.getUTCMonth(), maintenant.getUTCDate() + 1));
  const depuis = new Date(demain.getTime() - periode * 86_400_000);
  const avantDepuis = new Date(depuis.getTime() - periode * 86_400_000);
  const ops = projet === 'opsflow';
  const site = projet === 'site';
  const HORS_ECRANS = "requestPath in ('/installation', '/vers-simtech-vo')";
  const [t, avant, contacts, jours, pages, sources, pays, appareils, installations, horsEcrans, horsEcransAvant, ouvertures, redirections] = await Promise.all([
    src.compter(projet, depuis, demain),
    // La période d'avant peut remonter plus loin que ce que Vercel garde : elle vaut alors zéro (« pas de comparaison »).
    src.compter(projet, avantDepuis, depuis).catch((e) => { if (e instanceof StatsNonBranchees) throw e; return ZERO; }),
    site ? src.compter(projet, depuis, demain, "requestPath eq '/merci'") : ZERO,
    src.repartir(projet, 'day', depuis, demain, periode),
    src.repartir(projet, 'requestPath', depuis, demain, site ? 100 : 30),
    src.repartir(projet, 'referrerHostname', depuis, demain, 8),
    src.repartir(projet, 'country', depuis, demain, 8),
    src.repartir(projet, 'deviceType', depuis, demain, 5),
    ops ? src.compter(projet, depuis, demain, "requestPath eq '/installation'") : ZERO,
    ops ? src.compter(projet, depuis, demain, HORS_ECRANS) : ZERO,
    ops ? src.compter(projet, avantDepuis, depuis, HORS_ECRANS).catch(() => ZERO) : ZERO,
    ops ? src.compter(projet, depuis, demain, "requestPath eq '/'") : ZERO,
    ops ? src.compter(projet, depuis, demain, "requestPath eq '/vers-simtech-vo'") : ZERO,
  ]);
  const sans = (a: Total, b: Total): Total => ({ visiteurs: a.visiteurs, pages: Math.max(0, a.pages - b.pages) });
  const fiches = pages.filter((p) => /^\/ressources\/[^/]+\/?$/.test(p.cle)).reduce((n, p) => ({ visiteurs: n.visiteurs + p.visiteurs, pages: n.pages + p.pages }), ZERO);
  const r: Tableau = {
    projet, periode, total: sans(t, horsEcrans), avant: sans(avant, horsEcransAvant), fiches, contacts, installations, ouvertures, redirections,
    jours: joursComplets(jours, depuis, periode),
    pages: ops ? pages.filter((p) => !['/', '/installation', '/vers-simtech-vo'].includes(p.cle)) : pages,
    sources, pays, appareils,
  };
  if (!s) memoire.set(cle, { le: maintenant.getTime(), t: r });
  return r;
}

const titres = new Map<string, { le: number; titre: string | null }>();

/** Les titres des fiches les plus lues, lus sur le site public (gardés un jour ; nom de secours sinon). */
export async function titresDesFiches(chemins: string[], chercher: Chercher = fetch, maintenant = Date.now()): Promise<Record<string, string>> {
  const fiches = chemins.filter(estFiche).slice(0, 8);
  const lus = await Promise.all(fiches.map(async (chemin) => {
    const m = titres.get(chemin);
    if (m && maintenant - m.le < 86_400_000) return [chemin, m.titre] as const;
    try {
      const r = await chercher(`https://simtech-vo.fr${chemin}`, { signal: AbortSignal.timeout(3_000), cache: 'no-store' });
      const titre = r.ok ? titreDePage((await r.text()).slice(0, 20_000)) : null;
      titres.set(chemin, { le: maintenant, titre });
      return [chemin, titre] as const;
    } catch {
      return [chemin, null] as const;
    }
  }));
  return Object.fromEntries(lus.filter((x): x is readonly [string, string] => !!x[1]));
}

/** Temps passé sur SimFlow (table anonyme `usage_minutes` de SimFlow), avec la clé de SimFlow. */
export async function tempsSimflow(periode: Periode, maintenant = new Date(), chercher: Chercher = fetch, env: NodeJS.ProcessEnv = process.env): Promise<TempsSimflow> {
  const cle = env.SIMFLOW_SUPABASE_SECRET;
  if (!cle) throw new StatsNonBranchees('SIMFLOW_SUPABASE_SECRET');
  const depuis = jourParis(maintenant, -(2 * periode - 1));
  const r = await chercher(`${URL_SUPABASE_SIMFLOW}/rest/v1/usage_minutes?select=day,screen,minutes,visits&day=gte.${depuis}&limit=10000`, { headers: { apikey: cle, authorization: `Bearer ${cle}` }, cache: 'no-store' });
  if (r.status === 401 || r.status === 403) throw new StatsNonBranchees('Clé de SimFlow refusée');
  if (!r.ok) throw new Error(`SimFlow ${r.status} usage_minutes`);
  return calculerTemps((await r.json()) as LigneUsage[], periode, maintenant);
}
