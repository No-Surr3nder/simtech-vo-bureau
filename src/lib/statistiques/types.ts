/**
 * Statistiques (reprises de l'espace membres du site) : la fréquentation du site, de SimFlow et d'OpsFlow,
 * lue dans Vercel Web Analytics (mesure sans cookie), et le temps passé sur SimFlow, compté par SimFlow.
 */
export const EQUIPE_VERCEL = 'team_P25Ovehe6JAEvZttxJ4PrauG';
export const PROJETS = {
  site: { id: 'prj_5DXmGqGR0LbkdIQih5IgmADuF0vg', nom: 'Le site' },
  simflow: { id: 'prj_Pk5nhoe3eeY83LmrpelDM9CtnkUW', nom: 'SimFlow' },
  opsflow: { id: 'prj_T24BUUPMdcTVcclJzN6PuOoRCPcI', nom: 'OpsFlow' },
} as const;
export type Projet = keyof typeof PROJETS;
export const LISTE_PROJETS = Object.keys(PROJETS) as Projet[];
export const PERIODES = [7, 30, 90] as const;
export type Periode = (typeof PERIODES)[number];
export const NOM_PERIODE: Record<Periode, string> = { 7: '7 jours', 30: '30 jours', 90: '3 mois' };

export type Dimension = 'day' | 'requestPath' | 'referrerHostname' | 'country' | 'deviceType';
export interface Total { visiteurs: number; pages: number }
export interface Ligne extends Total { cle: string }

export interface Tableau {
  projet: Projet; periode: Periode;
  total: Total; avant: Total;
  /** Le site : ouvertures d'une fiche d'étude (parmi les 100 pages les plus vues) et formulaires de contact envoyés. */
  fiches: Total; contacts: Total;
  /** OpsFlow : installations (page virtuelle /installation), ouvertures (« / ») et départs vers le site. */
  installations: Total; ouvertures: Total; redirections: Total;
  jours: Ligne[]; pages: Ligne[]; sources: Ligne[]; pays: Ligne[]; appareils: Ligne[];
}

export interface TempsSimflow {
  minutes: number; minutesAvant: number; visites: number;
  jours: { jour: string; minutes: number }[];
  ecrans: { ecran: string; minutes: number }[];
}
export interface LigneUsage { day: string; screen: string; minutes: number; visits: number }
