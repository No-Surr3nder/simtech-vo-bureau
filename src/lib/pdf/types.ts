/** L'identité de l'asso, telle que la règle Réglages › L'asso (reglages.identite). */
export interface Identite {
  nom: string; nom_legal: string; forme: string; rna: string; siret: string; email: string; telephone: string; site: string;
  siege: { adresse: string; code_postal: string; ville: string };
  representant: { nom: string; qualite: string };
  tva: { assujettie: boolean | null; numero: string; mention: string };
  assurance: { assureur: string; police: string };
  banque: { titulaire: string; iban: string; bic: string };
  conditions_paiement: { delai_jours: number; penalites: string };
}

/** La décharge de responsabilité (reglages.decharge) : texte et statut. */
export interface Decharge {
  statut: 'projet' | 'validé';
  valide_le: string | null;
  articles: [string, string][];
  encadre: string;
}
