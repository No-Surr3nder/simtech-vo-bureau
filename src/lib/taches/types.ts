export const ETATS_TACHE = ['a_faire', 'en_cours', 'fini'] as const;
export type EtatTache = (typeof ETATS_TACHE)[number];

export const LIBELLES_ETAT: Record<EtatTache, string> = { a_faire: 'À faire', en_cours: 'En cours', fini: 'Fini' };

export interface Personne { id: string; prenom: string }

/** Une tâche telle que l'écran la montre. */
export interface Tache {
  id: string;
  titre: string;
  note: string | null;
  etat: EtatTache;
  echeance: string | null;
  responsable: Personne | null;
  creePar: Personne | null;
  creeLe: string;
  finiLe: string | null;
  /** Le dossier auquel appartient la tâche, s'il y en a un. */
  dossier: string | null;
}
