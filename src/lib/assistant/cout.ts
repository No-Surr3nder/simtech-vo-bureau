/**
 * Ce que coûte une réponse, en millionièmes de dollar, d'après les jetons comptés par l'API.
 * Tarifs de Claude Sonnet 5.5 (décembre 2026) : 2 $ par million de jetons lus, 10 $ écrits ; le cache
 * coûte 2,50 $ à écrire et 0,10 $ à relire. Une estimation : la facture de la Console fait foi.
 */
export const TARIFS_USD_PAR_MILLION = { entree: 2, sortie: 10, cacheEcrit: 2.5, cacheLu: 0.1 } as const;

export interface Jetons { entree: number; sortie: number; cacheLu: number; cacheEcrit: number }

export function coutMicroUsd(j: Jetons): number {
  const t = TARIFS_USD_PAR_MILLION;
  return Math.round(j.entree * t.entree + j.sortie * t.sortie + j.cacheEcrit * t.cacheEcrit + j.cacheLu * t.cacheLu);
}

export function additionner(a: Jetons, b: Partial<Jetons>): Jetons {
  return { entree: a.entree + (b.entree ?? 0), sortie: a.sortie + (b.sortie ?? 0), cacheLu: a.cacheLu + (b.cacheLu ?? 0), cacheEcrit: a.cacheEcrit + (b.cacheEcrit ?? 0) };
}

export const AUCUN_JETON: Jetons = { entree: 0, sortie: 0, cacheLu: 0, cacheEcrit: 0 };
