/** Une personne de l'équipe d'une formation. */
export interface MembreEquipe { id: string; prenom: string; responsable: boolean; telephone?: string | null }

/**
 * Une session vue par quelqu'un de son équipe : ce qu'il faut pour y aller et la tenir, rien d'autre
 * (jamais les prix, la note interne ni le dossier).
 */
export interface Session {
  id: string;
  titre: string;
  jour: string;
  jourFin: string | null;
  heureDebut: string | null;
  heureFin: string | null;
  lieu: string | null;
  point: { lon: number; lat: number } | null;
  aConfirmer: boolean;
  annule: boolean;
  stagiaires: number | null;
  consignes: string | null;
  /** Le service client (« SDIS A »), quand la session vient d'un dossier. */
  client: string | null;
  equipe: MembreEquipe[];
  /** La personne connectée est responsable sur place. */
  responsable: boolean;
}

/** L'équipe d'une formation, vue par le bureau, avec ses réglages. */
export interface EquipeFormation {
  equipe: MembreEquipe[];
  stagiaires: number | null;
  consignes: string | null;
}
