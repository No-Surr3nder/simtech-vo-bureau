export interface Zone { numero: number; jusqua_km: number | null; prix: number }

/** Les règles votées par le bureau (table « reglages », clé « deplacement »). */
export interface ReglesDeplacement {
  depart: { libelle: string; lon: number; lat: number };
  mesure: 'route';
  zones: Zone[];
  nuitee: number;
  /** Vide tant que le bureau ne l'a pas voté. */
  taux_km: number | null;
  vote_le: string;
}

export interface Trajet { km: number; minutes: number }
export interface Lieu { libelle: string; detail: string; lon: number; lat: number }
