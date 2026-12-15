/** Un support de la bibliothèque (le fichier est dans le tiroir privé « supports »). */
export interface Support {
  id: string;
  titre: string;
  nomFichier: string;
  typeMime: string | null;
  taille: number;
  majLe: string;
}

/** Dans la bibliothèque : avec le nombre de formations qui l'ont choisi. */
export interface SupportBibliotheque extends Support { formations: number }

/** Un support d'une de mes sessions. */
export interface SupportSession extends Support { evenement: string }

/** 50 Mo : la limite par fichier de l'offre gratuite de Supabase (réglée sur le tiroir). */
export const TAILLE_MAX_SUPPORT = 50 * 1024 * 1024;
