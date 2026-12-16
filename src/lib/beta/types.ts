/**
 * La Bêta de SimFlow (reprise de l'espace membres du site) : les invitations, les testeurs et leurs
 * retours vivent dans la base de SimFlow ; le Bureau les lit et les change pour le bureau.
 */
export const ADRESSE_SIMFLOW = 'https://simflow.simtech-vo.fr';
export const URL_SUPABASE_SIMFLOW = 'https://vhdowndbzacxsesojayf.supabase.co';
export const lienInvitation = (token: string) => `${ADRESSE_SIMFLOW}/?invitation=${token}`;
export const DUREES = [7, 15, 30] as const;
export const PROLONGATION_JOURS = 15;

export interface Invitation {
  id: string; token: string; label: string; email: string; duration_days: number;
  created_at: string; expires_at: string; used_by: string | null; used_at: string | null; created_by_label?: string | null;
}
/** Un testeur (profil SimFlow) : nom complet en un seul champ, SDIS lisible (« SDIS 33 »). */
export interface Testeur { id: string; nom: string; email: string; sdis: string; cis: string; beta_until: string }
/** Minutes d'usage actif d'un testeur, par jour et par écran (table `beta_usage` de SimFlow, testeurs seulement). */
export interface LigneUsage { user_id: string; day: string; screen: string; minutes: number; visits: number }
/** Ce qu'on sait de l'usage d'un testeur : temps total, écran le plus utilisé, dernier jour. */
export interface UsageTesteur { minutes: number; ecran: string | null; dernierJour: string | null }

export interface Retour {
  id: string; user_id: string; created_at: string; rating: number | null; tested: string[]; realism: string | null; ease: string | null;
  blockers: string[]; would_use: string | null; wants_training: boolean; message: string | null;
}

/** Libellés des réponses, repris tels quels de SimFlow (src/lib/beta/betaModel.ts). */
export const LIBELLES = {
  tested: { missions: 'Missions guidées', defis: 'Défis', libre: 'Simulation libre', atelier: 'Atelier (plans, défis)', 'labo-immeuble': 'Labo · immeuble', 'labo-parking': 'Labo · parking' } as Record<string, string>,
  realism: { oui: 'Oui, ça colle au terrain', plutot: 'Plutôt', non: 'Pas vraiment' } as Record<string, string>,
  ease: { facile: 'Facile', moyen: 'Moyen', difficile: 'Difficile' } as Record<string, string>,
  blockers: { demarrage: 'Je ne savais pas par où commencer', ventilateur: 'Placer ou régler le ventilateur', lecture: 'Lire la fumée, les couleurs, les courbes', vocabulaire: 'Le vocabulaire', lenteur: 'Lenteur ou bug', rien: 'Rien, tout roule' } as Record<string, string>,
  would_use: { oui: 'Oui', 'peut-etre': 'Peut-être', non: 'Non' } as Record<string, string>,
  note: { 1: 'Décevant', 2: 'Bof', 3: 'Correct', 4: 'Bien', 5: 'Excellent' } as Record<number, string>,
};
export const QUESTIONS = { realism: 'Fumée comme sur le terrain', ease: 'Prise en main', would_use: 'En formation dans son SDIS' };
